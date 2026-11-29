-- ============================================================
-- Quiz Tomb — host ownership + player identity hardening
--
-- Addresses audit findings H-2 (no resource ownership), H-3
-- (join_room trusts a client-supplied p_user_id), H-1 / M-1
-- (get_room_snapshot / submit_answer granted to anon).
--
-- Run with: supabase db reset (local) / supabase db push (prod)
-- ============================================================

-- ============================================================
-- 1. quizzes.created_by — every quiz has exactly one owning host
-- ============================================================
alter table public.quizzes
  add column if not exists created_by uuid references auth.users(id) on delete set null;

comment on column public.quizzes.created_by is
  'Auth user who owns this quiz. Every host mutation (edit, delete, open a room) requires created_by = auth.uid().';

create index if not exists quizzes_created_by_idx
  on public.quizzes (created_by);

-- Legacy adoption: content created before ownership existed is owned by the
-- oldest host account, so it stays editable instead of becoming an orphan.
update public.quizzes q
set created_by = (
  select u.id
  from auth.users u
  order by u.created_at asc
  limit 1
)
where q.created_by is null;

-- ============================================================
-- 2. Defense in depth: RLS policies that constrain the
--    service-role-adjacent paths even if a future action forgets
--    an ownership check.
-- ============================================================
grant insert, update, delete on public.quizzes to authenticated;

drop policy if exists "hosts manage their own quizzes" on public.quizzes;
create policy "hosts manage their own quizzes"
  on public.quizzes
  for all
  to authenticated
  using (created_by = auth.uid())
  with check (created_by = auth.uid());

-- ============================================================
-- 3. join_room — identity comes from the verified JWT, never the
--    caller (H-3). PostgREST runs the RPC as `authenticated`.
-- ============================================================
drop function if exists public.join_room(text, text, uuid, uuid);

create or replace function public.join_room(
  p_code          text,
  p_display_name  text,
  p_user_id       uuid default auth.uid(),
  p_session_token uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room        public.rooms;
  v_participant public.participants;
  v_name        text;
  v_count       int;
begin
  -- The identity is always the signed-in user; a caller cannot pick another.
  if p_user_id is null or p_user_id <> auth.uid() then
    raise exception 'UNAUTHORIZED' using errcode = '42501';
  end if;

  select * into v_room
  from public.rooms
  where code = upper(trim(p_code));

  if not found then
    raise exception 'ROOM_NOT_FOUND' using errcode = 'P0002';
  end if;
  if v_room.expires_at <= now() then
    raise exception 'ROOM_EXPIRED' using errcode = 'P0002';
  end if;

  -- Reconnect path: a valid token always wins, at any phase.
  if p_session_token is not null then
    select * into v_participant
    from public.participants
    where room_id = v_room.id and session_token = p_session_token;

    if found then
      -- Never hand a session token back for a row another user owns.
      if v_participant.user_id is null or v_participant.user_id <> auth.uid() then
        raise exception 'UNAUTHORIZED' using errcode = '42501';
      end if;

      update public.participants
      set last_seen_at = now()
      where id = v_participant.id;

      return jsonb_build_object(
        'participantId', v_participant.id,
        'sessionToken',  v_participant.session_token,
        'displayName',   v_participant.display_name,
        'reconnected',   true,
        'roomStatus',    v_room.status
      );
    end if;
  end if;

  -- Authenticated path: one participant row per auth user per room, at any
  -- phase. p_user_id is auth.uid(), so a client cannot claim another identity.
  select * into v_participant
  from public.participants
  where room_id = v_room.id and user_id = p_user_id;

  if found then
    update public.participants
    set last_seen_at = now()
    where id = v_participant.id;

    return jsonb_build_object(
      'participantId', v_participant.id,
      'sessionToken',  v_participant.session_token,
      'displayName',   v_participant.display_name,
      'reconnected',   true,
      'roomStatus',    v_room.status
    );
  end if;

  if v_room.status <> 'lobby' then
    raise exception 'ROOM_ALREADY_STARTED' using errcode = 'P0001';
  end if;

  v_name := regexp_replace(trim(p_display_name), '[[:cntrl:]]', '', 'g');
  v_name := regexp_replace(v_name, '\s+', ' ', 'g');

  if char_length(v_name) < 1 or char_length(v_name) > 24 then
    raise exception 'INVALID_NAME' using errcode = '22023';
  end if;

  select count(*) into v_count
  from public.participants
  where room_id = v_room.id;

  if v_count >= 200 then
    raise exception 'ROOM_FULL' using errcode = 'P0001';
  end if;

  begin
    insert into public.participants (room_id, display_name, user_id)
    values (v_room.id, v_name, p_user_id)
    returning * into v_participant;
  exception when unique_violation then
    -- Lost a race for the same (room, user): hand back the winning row.
    select * into v_participant
    from public.participants
    where room_id = v_room.id and user_id = p_user_id;

    if found then
      return jsonb_build_object(
        'participantId', v_participant.id,
        'sessionToken',  v_participant.session_token,
        'displayName',   v_participant.display_name,
        'reconnected',   true,
        'roomStatus',    v_room.status
      );
    end if;
    raise exception 'NAME_TAKEN' using errcode = '23505';
  end;

  return jsonb_build_object(
    'participantId', v_participant.id,
    'sessionToken',  v_participant.session_token,
    'displayName',   v_participant.display_name,
    'reconnected',   false,
    'roomStatus',    v_room.status
  );
end;
$$;

revoke all on function public.join_room(text, text, uuid, uuid) from public, anon;
grant execute on function public.join_room(text, text, uuid, uuid) to authenticated;

-- ============================================================
-- 4. submit_answer — bind the session token to the signed-in
--    user (M-1). An anon caller no longer holds a bearer
--    capability for scoring.
-- ============================================================
create or replace function public.submit_answer(
  p_code          text,
  p_session_token uuid,
  p_question_id   uuid,
  p_selected_index smallint
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room      public.rooms;
  v_q         public.questions;
  v_p         public.participants;
  v_elapsed   int;
  v_limit_ms  int;
  v_factor    numeric;
  v_base      int;
  v_bonus     int := 0;
  v_points    int := 0;
  v_correct   boolean;
  v_streak    int;
  v_answered  int;
  v_total     int;
begin
  if p_selected_index is null or p_selected_index not between 0 and 3 then
    raise exception 'INVALID_OPTION' using errcode = '22023';
  end if;

  select * into v_room
  from public.rooms
  where code = upper(trim(p_code));

  if not found then
    raise exception 'ROOM_NOT_FOUND' using errcode = 'P0002';
  end if;
  if v_room.status <> 'question' then
    raise exception 'NOT_ACCEPTING_ANSWERS' using errcode = 'P0001';
  end if;

  -- Lock the participant row so concurrent submissions cannot double-count.
  select * into v_p
  from public.participants
  where room_id = v_room.id and session_token = p_session_token
  for update;

  if not found then
    raise exception 'INVALID_SESSION' using errcode = 'P0001';
  end if;

  -- The token is a capability only for its owner (M-1).
  if v_p.user_id is not null and v_p.user_id <> auth.uid() then
    raise exception 'UNAUTHORIZED' using errcode = '42501';
  end if;

  select * into v_q
  from public.questions
  where id = p_question_id
    and quiz_id = v_room.quiz_id
    and position = v_room.current_question_index;

  if not found then
    raise exception 'QUESTION_MISMATCH' using errcode = 'P0001';
  end if;

  v_limit_ms := v_q.timer_seconds * 1000;

  v_elapsed := floor(
    extract(epoch from (now() - v_room.question_started_at)) * 1000
  )::int;

  if v_elapsed > v_limit_ms + 750 then
    raise exception 'TOO_LATE' using errcode = 'P0001';
  end if;

  v_elapsed  := greatest(0, least(v_limit_ms, v_elapsed));
  v_correct  := (p_selected_index = v_q.correct_index);
  v_factor   := greatest(0.25::numeric, 1 - 0.75 * (v_elapsed::numeric / v_limit_ms));
  v_base     := round(1000 * v_factor)::int * v_q.points_multiplier;

  if v_correct then
    v_streak := v_p.streak + 1;
    v_bonus  := least(500, greatest(0, (v_streak - 1) * 100));
    v_points := v_base + v_bonus;
  else
    v_streak := 0;
    v_bonus  := 0;
    v_points := 0;
  end if;

  insert into public.answers (
    room_id, question_id, participant_id,
    selected_index, is_correct, response_ms, points_awarded, streak_bonus
  ) values (
    v_room.id, v_q.id, v_p.id,
    p_selected_index, v_correct, v_elapsed, v_points, v_bonus
  );

  update public.participants
  set score             = score + v_points,
      streak            = v_streak,
      best_streak       = greatest(best_streak, v_streak),
      correct_count     = correct_count + case when v_correct then 1 else 0 end,
      answered_count    = answered_count + 1,
      total_response_ms = total_response_ms + v_elapsed,
      last_seen_at      = now()
  where id = v_p.id;

  select count(*) into v_answered
  from public.answers
  where room_id = v_room.id and question_id = v_q.id;

  select count(*) into v_total
  from public.participants
  where room_id = v_room.id;

  return jsonb_build_object(
    'isCorrect',       v_correct,
    'pointsAwarded',   v_points,
    'streakBonus',     v_bonus,
    'streak',          v_streak,
    'totalScore',      v_p.score + v_points,
    'responseMs',      v_elapsed,
    'answeredCount',   v_answered,
    'participantCount', v_total
  );
exception
  when unique_violation then
    raise exception 'ALREADY_ANSWERED' using errcode = 'P0001';
end;
$$;

revoke all on function public.submit_answer(text, uuid, uuid, smallint) from public, anon;
grant execute on function public.submit_answer(text, uuid, uuid, smallint) to authenticated;

-- ============================================================
-- 5. get_room_snapshot — authenticated players only (H-1). The
--    server action re-checks the session as well.
-- ============================================================
revoke all on function public.get_room_snapshot(text, uuid) from anon;
grant execute on function public.get_room_snapshot(text, uuid) to authenticated;