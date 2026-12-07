-- ============================================================
-- Quiz Tomb — pacing (auto-advance), optional leaderboard,
-- per-room overrides, and room-scoped player kicks.
--
-- Run with: supabase db reset (local) / supabase db push (prod)
-- NOTE: written for review; apply to hosted only after confirmation.
-- ============================================================

-- ============================================================
-- 1. Quiz-level auto-advance default (chosen in the builder)
-- ============================================================
alter table public.quizzes
  add column if not exists auto_advance boolean not null default true;

comment on column public.quizzes.auto_advance is
  'Quiz-level default for whether questions advance on their own after the timer. Rooms inherit this unless the host overrides it.';

-- ============================================================
-- 2. Room-level pacing + display overrides (authoritative per room)
-- ============================================================
alter table public.rooms
  add column if not exists auto_advance boolean not null default true,
  add column if not exists show_answers boolean not null default true,
  add column if not exists inter_question_seconds smallint not null default 5
    check (inter_question_seconds between 0 and 60),
  add column if not exists question_seconds smallint
    check (question_seconds is null or question_seconds between 5 and 300);

comment on column public.rooms.auto_advance is
  'Authoritative per-room auto-advance value (copied from the quiz at creation, overridable by the host).';
comment on column public.rooms.question_seconds is
  'Optional per-room question timer override; null means use each question''s own timer_seconds.';

-- ============================================================
-- 3. Widen the per-question timer bounds 10..60 -> 5..300
-- ============================================================
alter table public.questions drop constraint if exists questions_timer;
alter table public.questions
  add constraint questions_timer check (timer_seconds between 5 and 300);

-- ============================================================
-- 4. Room-scoped player ban
-- ============================================================
alter table public.participants
  add column if not exists kicked_at timestamptz;

comment on column public.participants.kicked_at is
  'When set, this participant is banned from THIS room only (kick + rejoin block). Other rooms are unaffected.';

-- ============================================================
-- 5. create_room — inherit the quiz default, allow per-room override
-- ============================================================
drop function if exists public.create_room(uuid);

create or replace function public.create_room(
  p_quiz_id                uuid,
  p_auto_advance           boolean default null,
  p_show_answers           boolean default true,
  p_inter_question_seconds smallint default 5,
  p_question_seconds       smallint default null
)
returns public.rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room          public.rooms;
  v_code          text;
  v_attempt       int := 0;
  v_auto_advance  boolean;
begin
  if not exists (
    select 1 from public.quizzes
    where id = p_quiz_id and visibility <> 'draft'
  ) then
    raise exception 'QUIZ_NOT_FOUND' using errcode = 'P0002';
  end if;

  if not exists (select 1 from public.questions where quiz_id = p_quiz_id) then
    raise exception 'QUIZ_EMPTY' using errcode = 'P0002';
  end if;

  -- Inherit the quiz default unless the host explicitly overrode it.
  select coalesce(p_auto_advance, q.auto_advance, true)
    into v_auto_advance
  from public.quizzes q
  where q.id = p_quiz_id;

  loop
    v_attempt := v_attempt + 1;
    v_code := public.generate_room_code();
    begin
      insert into public.rooms (
        code, quiz_id, auto_advance, show_answers,
        inter_question_seconds, question_seconds
      ) values (
        v_code, p_quiz_id, v_auto_advance, p_show_answers,
        p_inter_question_seconds, p_question_seconds
      )
      returning * into v_room;
      return v_room;
    exception when unique_violation then
      if v_attempt >= 10 then
        raise exception 'ROOM_CODE_EXHAUSTED' using errcode = 'P0001';
      end if;
    end;
  end loop;
end;
$$;

revoke all on function public.create_room(uuid, boolean, boolean, smallint, smallint)
  from public, anon, authenticated;
grant execute on function public.create_room(uuid, boolean, boolean, smallint, smallint)
  to service_role;

-- ============================================================
-- 6. advance_room — allow 'next' from 'question' too (skip reveal)
-- ============================================================
create or replace function public.advance_room(
  p_code             text,
  p_expected_version int,
  p_action           text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room  public.rooms;
  v_q     public.questions;
  v_next  int;
  v_total int;
  v_now   timestamptz := clock_timestamp();
begin
  select * into v_room
  from public.rooms
  where code = upper(trim(p_code))
  for update;

  if not found then
    raise exception 'ROOM_NOT_FOUND' using errcode = 'P0002';
  end if;
  if v_room.expires_at <= now() then
    raise exception 'ROOM_EXPIRED' using errcode = 'P0002';
  end if;
  if v_room.version <> p_expected_version then
    raise exception 'STALE_VERSION' using errcode = 'P0001',
      hint = 'Reload the room before retrying.';
  end if;

  select count(*) into v_total
  from public.questions
  where quiz_id = v_room.quiz_id;

  if p_action = 'start' then
    if v_room.status <> 'lobby' then
      raise exception 'INVALID_TRANSITION' using errcode = 'P0001';
    end if;

    select * into v_q
    from public.questions
    where quiz_id = v_room.quiz_id
    order by position
    limit 1;

    update public.rooms
    set status                 = 'question',
        current_question_index = 0,
        question_started_at    = v_now,
        question_ends_at       = v_now + make_interval(secs => coalesce(v_room.question_seconds, v_q.timer_seconds)),
        started_at             = coalesce(started_at, v_now),
        version                = version + 1
    where id = v_room.id
    returning * into v_room;

  elsif p_action = 'next' then
    -- 'next' is valid from reveal, leaderboard, or straight from question (skip reveal).
    if v_room.status not in ('question', 'reveal', 'leaderboard') then
      raise exception 'INVALID_TRANSITION' using errcode = 'P0001';
    end if;

    v_next := v_room.current_question_index + 1;
    if v_next >= v_total then
      raise exception 'NO_MORE_QUESTIONS' using errcode = 'P0001';
    end if;

    select * into v_q
    from public.questions
    where quiz_id = v_room.quiz_id and position = v_next;

    update public.rooms
    set status                 = 'question',
        current_question_index = v_next,
        question_started_at    = v_now,
        question_ends_at       = v_now + make_interval(secs => coalesce(v_room.question_seconds, v_q.timer_seconds)),
        revealed_at            = null,
        version                = version + 1
    where id = v_room.id
    returning * into v_room;

  elsif p_action = 'reveal' then
    if v_room.status <> 'question' then
      raise exception 'INVALID_TRANSITION' using errcode = 'P0001';
    end if;

    update public.rooms
    set status      = 'reveal',
        revealed_at = v_now,
        version     = version + 1
    where id = v_room.id
    returning * into v_room;

  elsif p_action = 'leaderboard' then
    if v_room.status <> 'reveal' then
      raise exception 'INVALID_TRANSITION' using errcode = 'P0001';
    end if;

    update public.rooms
    set status  = 'leaderboard',
        version = version + 1
    where id = v_room.id
    returning * into v_room;

  elsif p_action = 'finish' then
    if v_room.status not in ('reveal', 'leaderboard') then
      raise exception 'INVALID_TRANSITION' using errcode = 'P0001';
    end if;

    update public.rooms
    set status      = 'finished',
        finished_at = v_now,
        version     = version + 1
    where id = v_room.id
    returning * into v_room;

  else
    raise exception 'UNKNOWN_ACTION' using errcode = '22023';
  end if;

  return jsonb_build_object(
    'status',               v_room.status,
    'version',              v_room.version,
    'currentQuestionIndex', v_room.current_question_index,
    'totalQuestions',       v_total,
    'questionEndsAt',       v_room.question_ends_at
  );
end;
$$;

revoke all on function public.advance_room(text, int, text) from public, anon, authenticated;
grant execute on function public.advance_room(text, int, text) to service_role;

-- ============================================================
-- 7. tick_room — apply the due auto-advance transition atomically
--    (service_role only; hosts and players call it via a server action)
-- ============================================================
create or replace function public.tick_room(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room    public.rooms;
  v_q       public.questions;
  v_next    int;
  v_total   int;
  v_now     timestamptz := clock_timestamp();
  v_changed boolean := false;
begin
  select * into v_room
  from public.rooms
  where code = upper(trim(p_code))
  for update;

  if not found then
    raise exception 'ROOM_NOT_FOUND' using errcode = 'P0002';
  end if;
  if v_room.expires_at <= now() then
    raise exception 'ROOM_EXPIRED' using errcode = 'P0002';
  end if;

  select count(*) into v_total
  from public.questions
  where quiz_id = v_room.quiz_id;

  -- Auto-advance is opt-in per room; manual mode never ticks.
  --
  -- Flow: question -> (reveal, only when show_answers) -> wait the configured
  -- gap -> next question. The leaderboard is never a stop on the auto path.
  if v_room.auto_advance then
    if v_room.status = 'question'
       and v_room.question_ends_at is not null
       and v_now > v_room.question_ends_at + interval '750 milliseconds' then

      if v_room.show_answers then
        update public.rooms
        set status = 'reveal', revealed_at = v_now, version = version + 1
        where id = v_room.id
        returning * into v_room;
        v_changed := true;
      elsif v_now > v_room.question_ends_at
                 + interval '750 milliseconds'
                 + make_interval(secs => v_room.inter_question_seconds) then

        -- No reveal: the gap still runs, then the next question starts.
        v_next := v_room.current_question_index + 1;
        if v_next >= v_total then
          update public.rooms
          set status = 'finished', finished_at = v_now, version = version + 1
          where id = v_room.id
          returning * into v_room;
        else
          select * into v_q
          from public.questions
          where quiz_id = v_room.quiz_id and position = v_next;

          update public.rooms
          set status                 = 'question',
              current_question_index = v_next,
              question_started_at    = v_now,
              question_ends_at       = v_now + make_interval(secs => coalesce(v_room.question_seconds, v_q.timer_seconds)),
              revealed_at            = null,
              version                = version + 1
          where id = v_room.id
          returning * into v_room;
        end if;
        v_changed := true;
      end if;

    elsif v_room.status = 'reveal'
       and coalesce(v_room.revealed_at, v_room.question_ends_at) is not null
       and v_now > coalesce(v_room.revealed_at, v_room.question_ends_at)
                   + make_interval(secs => v_room.inter_question_seconds) then

      v_next := v_room.current_question_index + 1;
      if v_next >= v_total then
        update public.rooms
        set status = 'finished', finished_at = v_now, version = version + 1
        where id = v_room.id
        returning * into v_room;
      else
        select * into v_q
        from public.questions
        where quiz_id = v_room.quiz_id and position = v_next;

        update public.rooms
        set status                 = 'question',
            current_question_index = v_next,
            question_started_at    = v_now,
            question_ends_at       = v_now + make_interval(secs => coalesce(v_room.question_seconds, v_q.timer_seconds)),
            revealed_at            = null,
            version                = version + 1
        where id = v_room.id
        returning * into v_room;
      end if;
      v_changed := true;
    end if;
  end if;

  return jsonb_build_object(
    'changed',              v_changed,
    'status',               v_room.status,
    'version',              v_room.version,
    'currentQuestionIndex', v_room.current_question_index
  );
end;
$$;

revoke all on function public.tick_room(text) from public, anon, authenticated;
grant execute on function public.tick_room(text) to service_role;

-- ============================================================
-- 8. get_room_snapshot — exclude kicked players from every board,
--    and expose the room pacing fields.
-- ============================================================
create or replace function public.get_room_snapshot(
  p_code          text,
  p_session_token uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room        public.rooms;
  v_quiz        public.quizzes;
  v_q           public.questions;
  v_p           public.participants;
  v_total       int;
  v_answered    int;
  v_rank        int;
  v_question    jsonb;
  v_breakdown   jsonb;
  v_leaderboard jsonb := '[]'::jsonb;
  v_revealed    boolean;
begin
  select * into v_room
  from public.rooms
  where code = upper(trim(p_code));

  if not found then
    raise exception 'ROOM_NOT_FOUND' using errcode = 'P0002';
  end if;

  select * into v_quiz from public.quizzes where id = v_room.quiz_id;

  select count(*) into v_total
  from public.questions
  where quiz_id = v_room.quiz_id;

  if p_session_token is not null then
    select * into v_p
    from public.participants
    where room_id = v_room.id and session_token = p_session_token;

    if found then
      update public.participants set last_seen_at = now() where id = v_p.id;
    end if;
  end if;

  v_revealed := v_room.status in ('reveal', 'leaderboard', 'finished');

  if v_room.current_question_index >= 0 then
    select * into v_q
    from public.questions
    where quiz_id = v_room.quiz_id
      and position = v_room.current_question_index;

    if found then
      if v_revealed then
        select jsonb_agg(
                 jsonb_build_object('index', g.i, 'count', coalesce(c.cnt, 0))
                 order by g.i
               )
        into v_breakdown
        from generate_series(0, 3) as g(i)
        left join (
          select a.selected_index, count(*) as cnt
          from public.answers a
          join public.participants p on p.id = a.participant_id
          where a.room_id = v_room.id and a.question_id = v_q.id
            and p.kicked_at is null
          group by a.selected_index
        ) c on c.selected_index = g.i;
      end if;

      v_question := jsonb_build_object(
        'id',               v_q.id,
        'position',         v_q.position,
        'prompt',           v_q.prompt,
        'imageUrl',         v_q.image_url,
        'options',          v_q.options,
        -- Effective timer: the room override wins over the question's own.
        'timerSeconds',     coalesce(v_room.question_seconds, v_q.timer_seconds),
        'pointsMultiplier', v_q.points_multiplier,
        'startedAt',        v_room.question_started_at,
        'endsAt',           v_room.question_ends_at,
        -- Deliberately withheld until reveal (invariant I9).
        'correctIndex',     case when v_revealed then v_q.correct_index else null end,
        'explanation',      case when v_revealed then v_q.explanation   else null end,
        'breakdown',        case when v_revealed then v_breakdown       else null end
      );
    end if;
  end if;

  -- A kicked participant has no standing on any board.
  if v_p.id is not null and v_p.kicked_at is null then
    select count(*) + 1 into v_rank
    from public.participants p
    where p.room_id = v_room.id
      and p.kicked_at is null
      and (
        p.score > v_p.score
        or (p.score = v_p.score and p.total_response_ms < v_p.total_response_ms)
        or (p.score = v_p.score and p.total_response_ms = v_p.total_response_ms
            and p.joined_at < v_p.joined_at)
      );
  end if;

  if v_revealed then
    select coalesce(jsonb_agg(row_to_json(l)), '[]'::jsonb)
    into v_leaderboard
    from (
      select
        row_number() over (
          order by score desc, total_response_ms asc, joined_at asc
        ) as rank,
        display_name      as name,
        score,
        streak,
        correct_count     as "correctCount"
      from public.participants
      where room_id = v_room.id
        and kicked_at is null
      order by score desc, total_response_ms asc, joined_at asc
      limit 10
    ) l;
  end if;

  if v_q.id is not null then
    select count(*) into v_answered
    from public.answers a
    join public.participants p on p.id = a.participant_id
    where a.room_id = v_room.id and a.question_id = v_q.id
      and p.kicked_at is null;
  else
    v_answered := 0;
  end if;

  return jsonb_build_object(
    'room', jsonb_build_object(
      'code',                 v_room.code,
      'status',               v_room.status,
      'version',              v_room.version,
      'currentQuestionIndex', v_room.current_question_index,
      'totalQuestions',       v_total,
      'participantCount',     (select count(*) from public.participants where room_id = v_room.id and kicked_at is null),
      'answeredCount',        v_answered,
      'autoAdvance',          v_room.auto_advance,
      'showAnswers',          v_room.show_answers,
      'interQuestionSeconds', v_room.inter_question_seconds,
      'questionSeconds',      v_room.question_seconds,
      'revealedAt',           v_room.revealed_at,
      'questionsRemaining',   greatest(0, v_total - (v_room.current_question_index + 1))
    ),
    'quiz', jsonb_build_object(
      'title',      v_quiz.title,
      'slug',       v_quiz.slug,
      'category',   v_quiz.category,
      'coverTheme', v_quiz.cover_theme
    ),
    'question',    v_question,
    'me', case when v_p.id is null or v_p.kicked_at is not null then null else jsonb_build_object(
      'participantId', v_p.id,
      'displayName',   v_p.display_name,
      'score',         v_p.score,
      'streak',        v_p.streak,
      'correctCount',  v_p.correct_count,
      'rank',          v_rank
    ) end,
    'leaderboard', v_leaderboard
  );
end;
$$;

revoke all on function public.get_room_snapshot(text, uuid) from anon;
grant execute on function public.get_room_snapshot(text, uuid) to authenticated;

-- ============================================================
-- 8b. get_room_public — kicked participants are not a headcount
-- ============================================================
create or replace function public.get_room_public(p_code text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'code',             r.code,
    'status',           r.status,
    'quizTitle',        q.title,
    'quizSlug',         q.slug,
    'category',         q.category,
    'coverTheme',       q.cover_theme,
    'questionCount',    (select count(*) from public.questions qq where qq.quiz_id = q.id),
    'participantCount', (select count(*) from public.participants p
                         where p.room_id = r.id and p.kicked_at is null),
    'joinable',         (r.status = 'lobby' and r.expires_at > now())
  )
  from public.rooms r
  join public.quizzes q on q.id = r.quiz_id
  where r.code = upper(trim(p_code));
$$;

grant execute on function public.get_room_public(text) to anon, authenticated;

-- ============================================================
-- 9. join_room — block a kicked participant from THIS room only
-- ============================================================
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
      if v_participant.user_id is null or v_participant.user_id <> auth.uid() then
        raise exception 'UNAUTHORIZED' using errcode = '42501';
      end if;

      -- A kicked participant cannot reconnect to this room.
      if v_participant.kicked_at is not null then
        raise exception 'ROOM_BANNED' using errcode = 'P0001';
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

  -- Authenticated path: one participant row per auth user per room, at any phase.
  select * into v_participant
  from public.participants
  where room_id = v_room.id and user_id = p_user_id;

  if found then
    -- The ban is scoped to this room id; the same user is still free elsewhere.
    if v_participant.kicked_at is not null then
      raise exception 'ROOM_BANNED' using errcode = 'P0001';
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
  where room_id = v_room.id and kicked_at is null;

  if v_count >= 200 then
    raise exception 'ROOM_FULL' using errcode = 'P0001';
  end if;

  begin
    insert into public.participants (room_id, display_name, user_id)
    values (v_room.id, v_name, p_user_id)
    returning * into v_participant;
  exception when unique_violation then
    select * into v_participant
    from public.participants
    where room_id = v_room.id and user_id = p_user_id;

    if found then
      if v_participant.kicked_at is not null then
        raise exception 'ROOM_BANNED' using errcode = 'P0001';
      end if;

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
-- 10. submit_answer — a kicked participant's token is dead (INVALID_SESSION)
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

  select * into v_p
  from public.participants
  where room_id = v_room.id and session_token = p_session_token
  for update;

  if not found then
    raise exception 'INVALID_SESSION' using errcode = 'P0001';
  end if;

  if v_p.user_id is not null and v_p.user_id <> auth.uid() then
    raise exception 'UNAUTHORIZED' using errcode = '42501';
  end if;

  -- A kicked participant can no longer score.
  if v_p.kicked_at is not null then
    raise exception 'INVALID_SESSION' using errcode = 'P0001';
  end if;

  select * into v_q
  from public.questions
  where id = p_question_id
    and quiz_id = v_room.quiz_id
    and position = v_room.current_question_index;

  if not found then
    raise exception 'QUESTION_MISMATCH' using errcode = 'P0001';
  end if;

  v_limit_ms := coalesce(v_room.question_seconds, v_q.timer_seconds) * 1000;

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
  from public.answers a
  join public.participants p on p.id = a.participant_id
  where a.room_id = v_room.id and a.question_id = v_q.id
    and p.kicked_at is null;

  select count(*) into v_total
  from public.participants
  where room_id = v_room.id and kicked_at is null;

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