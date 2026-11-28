-- ============================================================
-- Sportify Arena — initial schema (SPEC §5)
-- Run with: supabase db reset  (local) / supabase db push (prod)
-- ============================================================

-- ============================================================
-- 0. Extensions
-- ============================================================
create extension if not exists pgcrypto;      -- gen_random_uuid()

-- ============================================================
-- 1. Enums
-- ============================================================
create type public.sport_category as enum
  ('cricket', 'football', 'kabaddi', 'athletics', 'fun_trivia');

create type public.quiz_visibility as enum
  ('draft', 'unlisted', 'public');

create type public.cover_theme as enum
  ('court_green', 'stadium_night', 'saffron_flare',
   'ocean_blue', 'midnight_purple', 'sunset_orange');

create type public.room_status as enum
  ('lobby', 'question', 'reveal', 'leaderboard', 'finished');

-- ============================================================
-- 2. Helper: option-array validation (immutable, usable in CHECK)
-- ============================================================
create or replace function public.is_valid_options(p_options jsonb)
returns boolean
language sql
immutable
parallel safe
as $$
  select jsonb_typeof(p_options) = 'array'
     and jsonb_array_length(p_options) = 4
     and not exists (
       select 1
       from jsonb_array_elements(p_options) as e(v)
       where jsonb_typeof(v) <> 'string'
          or char_length(v #>> '{}') not between 1 and 120
     );
$$;

-- ============================================================
-- 3. quizzes
-- ============================================================
create table public.quizzes (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null unique,
  title         text not null,
  description   text not null default '',
  category      public.sport_category not null,
  cover_theme   public.cover_theme not null default 'court_green',
  visibility    public.quiz_visibility not null default 'draft',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  published_at  timestamptz,

  constraint quizzes_slug_format
    check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 80),
  constraint quizzes_title_len
    check (char_length(title) between 3 and 120),
  constraint quizzes_description_len
    check (char_length(description) <= 500),
  constraint quizzes_published_consistency
    check (visibility <> 'public' or published_at is not null)
);

comment on table public.quizzes is
  'A reusable quiz. visibility=public is listed and indexable; unlisted is playable by link; draft is hidden.';

-- ============================================================
-- 4. questions
-- ============================================================
create table public.questions (
  id                uuid primary key default gen_random_uuid(),
  quiz_id           uuid not null references public.quizzes(id) on delete cascade,
  position          integer not null,
  prompt            text not null,
  image_url         text,
  options           jsonb not null,
  correct_index     smallint not null,
  explanation       text not null default '',
  timer_seconds     smallint not null default 20,
  points_multiplier smallint not null default 1,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),

  constraint questions_position_non_negative check (position >= 0),
  constraint questions_position_unique unique (quiz_id, position),
  constraint questions_prompt_len check (char_length(prompt) between 3 and 300),
  constraint questions_options_valid check (public.is_valid_options(options)),
  constraint questions_correct_index check (correct_index between 0 and 3),
  constraint questions_explanation_len check (char_length(explanation) <= 600),
  constraint questions_timer check (timer_seconds between 10 and 60),
  constraint questions_multiplier check (points_multiplier in (1, 2)),
  constraint questions_image_url_https
    check (image_url is null or image_url ~ '^https://')
);

-- ============================================================
-- 5. rooms
-- ============================================================
create table public.rooms (
  id                     uuid primary key default gen_random_uuid(),
  code                   text not null unique,
  quiz_id                uuid not null references public.quizzes(id) on delete cascade,
  status                 public.room_status not null default 'lobby',
  current_question_index integer not null default -1,
  question_started_at    timestamptz,
  question_ends_at       timestamptz,
  revealed_at            timestamptz,
  version                integer not null default 0,
  created_at             timestamptz not null default now(),
  started_at             timestamptz,
  finished_at            timestamptz,
  expires_at             timestamptz not null default (now() + interval '6 hours'),

  constraint rooms_code_format check (code ~ '^[0-9]{6}$'),
  constraint rooms_index_range check (current_question_index between -1 and 99),
  constraint rooms_lobby_index
    check (status <> 'lobby' or current_question_index = -1),
  constraint rooms_version_non_negative check (version >= 0)
);

comment on column public.rooms.version is
  'Optimistic concurrency token. Every host transition increments it; callers must pass the version they last saw.';

comment on column public.rooms.expires_at is
  'A room expires 6 h after creation (invariant I11).';

-- ============================================================
-- 6. participants
-- ============================================================
create table public.participants (
  id                uuid primary key default gen_random_uuid(),
  room_id           uuid not null references public.rooms(id) on delete cascade,
  display_name      text not null,
  session_token     uuid not null default gen_random_uuid(),
  score             integer not null default 0,
  streak            integer not null default 0,
  best_streak       integer not null default 0,
  correct_count     integer not null default 0,
  answered_count    integer not null default 0,
  total_response_ms bigint not null default 0,
  joined_at         timestamptz not null default now(),
  last_seen_at      timestamptz not null default now(),

  constraint participants_name_len
    check (char_length(display_name) between 1 and 24),
  constraint participants_score_non_negative check (score >= 0),
  constraint participants_streak_non_negative check (streak >= 0)
);

-- Case-insensitive uniqueness per room (invariant I12).
create unique index participants_room_name_key
  on public.participants (room_id, lower(display_name));

-- ============================================================
-- 7. answers
-- ============================================================
create table public.answers (
  id             bigint generated always as identity primary key,
  room_id        uuid not null references public.rooms(id) on delete cascade,
  question_id    uuid not null references public.questions(id) on delete cascade,
  participant_id uuid not null references public.participants(id) on delete cascade,
  selected_index smallint not null,
  is_correct     boolean not null,
  response_ms    integer not null,
  points_awarded integer not null default 0,
  streak_bonus   integer not null default 0,
  created_at     timestamptz not null default now(),

  constraint answers_selected_index check (selected_index between 0 and 3),
  constraint answers_response_ms check (response_ms >= 0),
  constraint answers_points_non_negative check (points_awarded >= 0),
  constraint answers_one_per_question unique (participant_id, question_id)
);

-- ============================================================
-- 8. Indexes
-- ============================================================

-- Public discovery
create index quizzes_public_category_idx
  on public.quizzes (category, published_at desc)
  where visibility = 'public';

create index quizzes_public_published_idx
  on public.quizzes (published_at desc)
  where visibility = 'public';

-- Question ordering
create index questions_quiz_position_idx
  on public.questions (quiz_id, position);

-- Room lookup and housekeeping
create index rooms_status_expires_idx
  on public.rooms (status, expires_at);
create index rooms_quiz_idx
  on public.rooms (quiz_id, created_at desc);

-- Leaderboard reads
create index participants_leaderboard_idx
  on public.participants (room_id, score desc, total_response_ms asc, joined_at asc);

-- Answer aggregation for the host breakdown
create index answers_room_question_idx
  on public.answers (room_id, question_id);
create index answers_participant_idx
  on public.answers (participant_id);

-- ============================================================
-- 9. Triggers
-- ============================================================

-- Keep updated_at fresh.
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger quizzes_touch_updated_at
  before update on public.quizzes
  for each row execute function public.touch_updated_at();

create trigger questions_touch_updated_at
  before update on public.questions
  for each row execute function public.touch_updated_at();

-- Stamp published_at exactly once when a quiz first becomes public.
create or replace function public.stamp_published_at()
returns trigger
language plpgsql
as $$
begin
  if new.visibility = 'public' and new.published_at is null then
    new.published_at := now();
  end if;
  return new;
end;
$$;

create trigger quizzes_stamp_published_at
  before insert or update of visibility on public.quizzes
  for each row execute function public.stamp_published_at();

-- Reject question reordering that would create gaps or duplicates.
create or replace function public.assert_contiguous_positions(p_quiz_id uuid)
returns void
language plpgsql
as $$
declare
  v_count int;
  v_min int;
  v_max int;
  v_distinct int;
begin
  select count(*), min(position), max(position), count(distinct position)
    into v_count, v_min, v_max, v_distinct
  from public.questions
  where quiz_id = p_quiz_id;

  if v_count = 0 then return; end if;
  if v_min <> 0 or v_max <> v_count - 1 or v_distinct <> v_count then
    raise exception 'QUESTIONS_NOT_CONTIGUOUS'
      using errcode = 'P0001',
            hint = 'Positions must be 0..n-1 with no gaps or duplicates.';
  end if;
end;
$$;

-- ============================================================
-- 10. Row Level Security — deny by default
-- ============================================================
alter table public.quizzes      enable row level security;
alter table public.questions    enable row level security;
alter table public.rooms        enable row level security;
alter table public.participants enable row level security;
alter table public.answers      enable row level security;

-- Remove Supabase's default table grants so RLS is the only gate.
revoke all on public.quizzes      from anon, authenticated;
revoke all on public.questions    from anon, authenticated;
revoke all on public.rooms        from anon, authenticated;
revoke all on public.participants from anon, authenticated;
revoke all on public.answers      from anon, authenticated;

-- Public discovery: published quizzes only.
grant select on public.quizzes to anon, authenticated;

create policy "published quizzes are readable"
  on public.quizzes
  for select
  to anon, authenticated
  using (visibility = 'public');

-- No policies are created for questions / rooms / participants / answers.
-- With RLS enabled and no policy, every anon/authenticated access is denied.
-- The service role bypasses RLS and is used only in server actions.

-- ============================================================
-- 11. Functions (RPCs)
-- ============================================================

-- ---------- 11.1 Room code generation ----------
create or replace function public.generate_room_code()
returns text
language sql
volatile
as $$
  -- Six digits, zero-padded: 000000-999999.
  select lpad(floor(random() * 1000000)::int::text, 6, '0');
$$;

-- ---------- 11.2 create_room (host only) ----------
create or replace function public.create_room(p_quiz_id uuid)
returns public.rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room    public.rooms;
  v_code    text;
  v_attempt int := 0;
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

  loop
    v_attempt := v_attempt + 1;
    v_code := public.generate_room_code();
    begin
      insert into public.rooms (code, quiz_id)
      values (v_code, p_quiz_id)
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

revoke all on function public.create_room(uuid) from public, anon, authenticated;
grant execute on function public.create_room(uuid) to service_role;

-- ---------- 11.3 join_room (public) ----------
create or replace function public.join_room(
  p_code          text,
  p_display_name  text,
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
    insert into public.participants (room_id, display_name)
    values (v_room.id, v_name)
    returning * into v_participant;
  exception when unique_violation then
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

grant execute on function public.join_room(text, text, uuid) to anon, authenticated;

-- ---------- 11.4 get_room_public (public) ----------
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
    'participantCount', (select count(*) from public.participants p where p.room_id = r.id),
    'joinable',         (r.status = 'lobby' and r.expires_at > now())
  )
  from public.rooms r
  join public.quizzes q on q.id = r.quiz_id
  where r.code = upper(trim(p_code));
$$;

grant execute on function public.get_room_public(text) to anon, authenticated;

-- ---------- 11.5 get_room_snapshot (public) ----------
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
          select selected_index, count(*) as cnt
          from public.answers
          where room_id = v_room.id and question_id = v_q.id
          group by selected_index
        ) c on c.selected_index = g.i;
      end if;

      v_question := jsonb_build_object(
        'id',               v_q.id,
        'position',         v_q.position,
        'prompt',           v_q.prompt,
        'imageUrl',         v_q.image_url,
        'options',          v_q.options,
        'timerSeconds',     v_q.timer_seconds,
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

  if v_p.id is not null then
    select count(*) + 1 into v_rank
    from public.participants p
    where p.room_id = v_room.id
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
      order by score desc, total_response_ms asc, joined_at asc
      limit 10
    ) l;
  end if;

  if v_q.id is not null then
    select count(*) into v_answered
    from public.answers
    where room_id = v_room.id and question_id = v_q.id;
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
      'participantCount',     (select count(*) from public.participants where room_id = v_room.id),
      'answeredCount',        v_answered
    ),
    'quiz', jsonb_build_object(
      'title',      v_quiz.title,
      'slug',       v_quiz.slug,
      'category',   v_quiz.category,
      'coverTheme', v_quiz.cover_theme
    ),
    'question',    v_question,
    'me', case when v_p.id is null then null else jsonb_build_object(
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

grant execute on function public.get_room_snapshot(text, uuid) to anon, authenticated;

-- ---------- 11.6 submit_answer (public) ----------
-- The only write path available to a player, and the only place points are computed.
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

grant execute on function public.submit_answer(text, uuid, uuid, smallint)
  to anon, authenticated;

-- ---------- 11.7 advance_room (host only) ----------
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
        question_ends_at       = v_now + make_interval(secs => v_q.timer_seconds),
        started_at             = coalesce(started_at, v_now),
        version                = version + 1
    where id = v_room.id
    returning * into v_room;

  elsif p_action = 'next' then
    if v_room.status not in ('reveal', 'leaderboard') then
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
        question_ends_at       = v_now + make_interval(secs => v_q.timer_seconds),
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

-- ---------- 11.8 reorder_questions (host only) ----------
create or replace function public.reorder_questions(
  p_quiz_id     uuid,
  p_ordered_ids uuid[]
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count int;
begin
  select count(*) into v_count
  from public.questions where quiz_id = p_quiz_id;

  if v_count <> coalesce(array_length(p_ordered_ids, 1), 0) then
    raise exception 'ORDER_LENGTH_MISMATCH' using errcode = '22023';
  end if;

  if (select count(distinct x) from unnest(p_ordered_ids) as x) <> v_count then
    raise exception 'ORDER_DUPLICATE_IDS' using errcode = '22023';
  end if;

  if exists (
    select 1 from unnest(p_ordered_ids) as x
    where not exists (
      select 1 from public.questions q
      where q.id = x and q.quiz_id = p_quiz_id
    )
  ) then
    raise exception 'ORDER_FOREIGN_ID' using errcode = '22023';
  end if;

  update public.questions
  set position = position + 1000
  where quiz_id = p_quiz_id;

  update public.questions q
  set position = u.ord - 1
  from unnest(p_ordered_ids) with ordinality as u(id, ord)
  where q.id = u.id and q.quiz_id = p_quiz_id;

  perform public.assert_contiguous_positions(p_quiz_id);
end;
$$;

revoke all on function public.reorder_questions(uuid, uuid[])
  from public, anon, authenticated;
grant execute on function public.reorder_questions(uuid, uuid[]) to service_role;

-- ---------- 11.9 purge_expired_rooms ----------
create or replace function public.purge_expired_rooms()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_deleted int;
begin
  delete from public.rooms where expires_at < now() - interval '1 hour';
  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

revoke all on function public.purge_expired_rooms() from public, anon, authenticated;
grant execute on function public.purge_expired_rooms() to service_role;

-- ============================================================
-- 12. Realtime channel authorization (SPEC §5.7)
-- ============================================================
-- alter table realtime.messages enable row level security;

-- Hosted projects grant these by default. Run this only if Realtime returns
-- "permission denied for table messages".
grant select, insert on realtime.messages to anon, authenticated;

-- A topic is authorized if it names a live room: 'room:<CODE>'.
create or replace function public.is_room_topic(p_topic text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.rooms r
    where p_topic = 'room:' || r.code
      and r.expires_at > now()
  );
$$;

grant execute on function public.is_room_topic(text) to anon, authenticated;

-- Receive broadcast + presence on a live room topic.
create policy "room topic read"
  on realtime.messages
  for select
  to anon, authenticated
  using (public.is_room_topic(realtime.topic()));

-- Clients may only write Presence. Game-state Broadcasts come from the
-- server with the secret key, which bypasses RLS.
create policy "room topic presence write"
  on realtime.messages
  for insert
  to anon, authenticated
  with check (
    public.is_room_topic(realtime.topic())
    and realtime.messages.extension = 'presence'
  );