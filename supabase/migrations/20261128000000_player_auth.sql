-- ============================================================
-- Sportify Arena — player identity binding
--
-- Players now sign in with an approved-domain Google account before joining,
-- so every participant row is tied to an auth user and a user can hold at most
-- one participant row per room ("cannot join the same room twice").
-- ============================================================

-- ============================================================
-- 6b. participants.user_id
-- ============================================================
alter table public.participants
  add column if not exists user_id uuid references auth.users(id) on delete cascade;

comment on column public.participants.user_id is
  'Auth user this participant row belongs to. Null only for rows created before player sign-in existed.';

-- One row per auth user per room.
create unique index if not exists participants_room_user_key
  on public.participants (room_id, user_id)
  where user_id is not null;

-- ============================================================
-- 11.3 join_room (public) — new signature with p_user_id
-- ============================================================
drop function if exists public.join_room(text, text, uuid);

create or replace function public.join_room(
  p_code          text,
  p_display_name  text,
  p_user_id       uuid default null,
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
  -- phase. The server action derives p_user_id from the Supabase session, so a
  -- client cannot claim somebody else's identity.
  if p_user_id is not null then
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
    if p_user_id is not null then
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

-- Sign-in is required to play, so anon no longer needs the RPC.
revoke all on function public.join_room(text, text, uuid, uuid) from public, anon;
grant execute on function public.join_room(text, text, uuid, uuid) to authenticated;