# Smoke test — pacing, optional leaderboard, per-room overrides, kicks

Run this after `supabase/migrations/20261206120000_pacing_kicks.sql` is applied to the
hosted project. Every scenario is observable from the UI unless a SQL check is noted.

Pre-flight (SQL editor):

```sql
select column_name from information_schema.columns
where table_schema = 'public' and table_name = 'rooms'
  and column_name in ('auto_advance','show_answers','inter_question_seconds','question_seconds');
-- expect 4 rows

select column_name from information_schema.columns
where table_schema = 'public' and table_name = 'quizzes' and column_name = 'auto_advance';
-- expect 1 row

select column_name from information_schema.columns
where table_schema = 'public' and table_name = 'participants' and column_name = 'kicked_at';
-- expect 1 row

select proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname = 'tick_room';
-- expect 1 row
```

---

## 1. Auto-advance with no host click

1. Builder: a quiz with `auto-advance` **on** and 3 questions, each 5 s.
2. Create a room, accept the prefilled settings, start it.
3. Do **not** touch the host controls. Watch the host panel and one player tab.

**Pass:** the room moves `question → reveal → question` by itself; the host shows
`Auto-advance in Xs` then `Next in Xs`; the player shows `Revealing in Xs` /
`Next question in Xs`. No leaderboard appears at any point.

## 2. Next without the leaderboard

1. Let a question reach `reveal` with auto-advance **off**.
2. Press the primary button (`Next question`).

**Pass:** the next question starts; the leaderboard is never shown unless
`Show leaderboard` is pressed explicitly.

## 3. Skip from `question`

1. During a live question, press `Skip to next question` (secondary).

**Pass:** the room jumps straight to the next question with no reveal. The button is
absent on the final question.

## 4. Kick mid-question

1. Two players in a room; one has already answered.
2. Host → Players → remove icon on the answering player → confirm.

**Pass:**
- Player tab shows `Removed from this room` immediately (realtime event), plus after reload.
- Host roster drops them and the participant count decreases.
- The answer breakdown and live answered counter no longer count their answer.
- That player's `submit_answer` no longer scores (session dead for this room).

## 5. Kicked player cannot rejoin *that* room, but can join another

1. With the banned Google account, reload `/play/<code>` of the same room.

**Pass:** `Removed from this room` (join raises `ROOM_BANNED`).

2. Open a **different** room with the same account.

**Pass:** joins normally.

## 6. Quiz default inherited, per-room override wins

1. Quiz A with `auto-advance` **on**. Open a room with the dialog untouched → create.
2. Quiz A again, but switch auto-advance **off** in the dialog → create.

**Pass:** room 1 auto-advances; room 2 waits for the host. The quiz itself is
unchanged in the builder.

SQL cross-check:

```sql
select r.code, r.auto_advance as room_value, q.auto_advance as quiz_value
from rooms r join quizzes q on q.id = r.quiz_id
order by r.created_at desc limit 2;
```

## 7. Timer bounds 5 / 300

1. Builder question timer: 5 and 300 are accepted; 4 and 301 are rejected.
2. Room settings → question timer: empty = per-question, 5 and 300 accepted.
3. During a game with a room override of 60 on a 20 s question, answers stay open
   until 60 s and scoring scales against 60 s (not 20 s).

## 8. Answer key is null before reveal

1. As a player, open DevTools → Network → the `getSnapshot` server-action response
   (or the room page RSC payload) during a live question.

**Pass:** `question.correctIndex` and `question.explanation` are `null`; they appear
only after `reveal`.

## 9. Manual mode still waits for the host

1. Room with auto-advance off, 5 s question, answer nothing.

**Pass:** after the timer the player sees `Time's up — waiting for the host.` and the
room does not move until the host presses `Reveal answers`.

---

## Client wiring to watch while running

- Player: 4 s poll only while the realtime channel is disconnected; 12 s heartbeat
  while connected; 3 s `tickRoom` while `autoAdvance` and the room is in
  `question`/`reveal`; identical snapshots are dropped by the JSON signature guard.
- Host: 3 s `tickRoom` under the same conditions, 5 s roster refresh, 2 s live
  answer count during `question`.
- `tickRoom` is a no-op above 1 call/s/room per server instance and requires the
  caller to be the owning host or a non-kicked participant.
