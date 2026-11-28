-- ============================================================
-- Sportify Arena seed — Sportify Kabaddi Championship (SPEC §5.8)
-- Idempotent: safe to run repeatedly.
-- ============================================================

do $$
declare
  v_quiz_id uuid;
begin
  insert into public.quizzes
    (slug, title, description, category, cover_theme, visibility)
  values (
    'sportify-kabaddi-championship',
    'Sportify Kabaddi Championship',
    'Fifteen questions on court dimensions, raid rules, Pro Kabaddi milestones and the Indian stars who took kabaddi to the world.',
    'kabaddi',
    'court_green',
    'public'
  )
  on conflict (slug) do update set
    title       = excluded.title,
    description = excluded.description,
    category    = excluded.category,
    cover_theme = excluded.cover_theme,
    visibility  = excluded.visibility
  returning id into v_quiz_id;

  delete from public.questions where quiz_id = v_quiz_id;

  insert into public.questions
    (quiz_id, position, prompt, options, correct_index, explanation, timer_seconds, points_multiplier)
  values
    (v_quiz_id, 0,
     'How many players from each team are on the mat during a standard kabaddi match?',
     '["5","6","7","8"]'::jsonb, 2,
     'Seven players per side, with up to five substitutes. A raider must return to their half within 30 seconds.',
     15, 1),

    (v_quiz_id, 1,
     'What is the maximum duration of a single raid?',
     '["20 seconds","25 seconds","30 seconds","45 seconds"]'::jsonb, 2,
     'The raider has 30 seconds to cross the baulk line, touch a defender and get back to their own half.',
     15, 1),

    (v_quiz_id, 2,
     'What are the standard court dimensions for a men''s kabaddi match?',
     '["13 m × 10 m","12 m × 8 m","14 m × 11 m","11 m × 9 m"]'::jsonb, 0,
     'Men play on a 13 m × 10 m court; the women''s court is smaller at 12 m × 8 m.',
     20, 1),

    (v_quiz_id, 3,
     'What are the standard court dimensions for a women''s kabaddi match?',
     '["13 m × 10 m","12 m × 8 m","12 m × 10 m","10 m × 8 m"]'::jsonb, 1,
     'The women''s court measures 12 m × 8 m, with a 3 m baulk line instead of the men''s 3.75 m.',
     20, 1),

    (v_quiz_id, 4,
     'In the men''s game, how far is the baulk line from the midline?',
     '["2.75 m","3.00 m","3.75 m","4.50 m"]'::jsonb, 2,
     'The baulk line is 3.75 m from the midline for men and 3 m for women. A raider must cross it for the raid to count.',
     20, 2),

    (v_quiz_id, 5,
     'The bonus line lies how far beyond the baulk line?',
     '["0.5 m","1 m","1.5 m","2 m"]'::jsonb, 1,
     'A bonus point needs the raider to cross the bonus line with at least six defenders on the mat and the trailing foot in the air.',
     25, 2),

    (v_quiz_id, 6,
     'How many points is a super tackle worth?',
     '["1 point","2 points","3 points","4 points"]'::jsonb, 1,
     'When a team with three or fewer defenders stops a raid, it earns a super tackle — 2 points.',
     20, 1),

    (v_quiz_id, 7,
     'How many points are awarded for an all-out?',
     '["1 point","2 points","3 points","5 points"]'::jsonb, 1,
     'An all-out is worth 2 points, and the team that was cleared revives all seven players.',
     15, 1),

    (v_quiz_id, 8,
     'In kabaddi, "Lona" is another name for which event?',
     '["A super raid","An all-out","A do-or-die raid","A bonus point"]'::jsonb, 1,
     'Lona is the traditional term for an all-out — putting every opposing player out in one sequence.',
     20, 2),

    (v_quiz_id, 9,
     'In which year did kabaddi debut as a medal sport at the Asian Games?',
     '["1982","1986","1990","1994"]'::jsonb, 2,
     'Kabaddi became a medal event at the 1990 Beijing Asian Games, where India won the men''s gold.',
     20, 2),

    (v_quiz_id, 10,
     'Which Indian captain, nicknamed "Captain Cool", led the national team to multiple international titles?',
     '["Anup Kumar","Pardeep Narwal","Ajay Thakur","Rakesh Kumar"]'::jsonb, 0,
     'Anup Kumar captained India to gold at the 2014 Asian Games and to the 2016 Kabaddi World Cup title.',
     25, 2),

    (v_quiz_id, 11,
     'Which city hosted the 2016 Kabaddi World Cup?',
     '["Mumbai","Ahmedabad","Jaipur","Hyderabad"]'::jsonb, 1,
     'The 2016 Kabaddi World Cup was played at the TransStadia Arena in Ahmedabad, where India beat Iran in the final.',
     25, 2),

    (v_quiz_id, 12,
     'Which team won the inaugural Pro Kabaddi League title in 2014?',
     '["Patna Pirates","U Mumba","Jaipur Pink Panthers","Bengaluru Bulls"]'::jsonb, 2,
     'Jaipur Pink Panthers, owned by Abhishek Bachchan, beat U Mumba in the 2014 final.',
     20, 1),

    (v_quiz_id, 13,
     'Which franchise has won the most Pro Kabaddi League titles?',
     '["U Mumba","Patna Pirates","Bengaluru Bulls","Dabang Delhi"]'::jsonb, 1,
     'Patna Pirates hold the record with three titles, all won between 2016 and 2017.',
     20, 2),

    (v_quiz_id, 14,
     'Smita Kumari was part of India''s gold-medal women''s kabaddi team at which Asian Games?',
     '["2006 Doha","2010 Guangzhou","2014 Incheon","2018 Jakarta"]'::jsonb, 1,
     'Women''s kabaddi debuted at the 2010 Guangzhou Asian Games, where India took gold; Smita Kumari was in that squad.',
     25, 2);
end;
$$;

-- Seed verification: expect "Sportify Kabaddi Championship | 15"
-- select q.title, count(*) as questions
-- from public.quizzes q
-- join public.questions qq on qq.quiz_id = q.id
-- where q.slug = 'sportify-kabaddi-championship'
-- group by q.title;