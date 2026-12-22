# Semita engine

Planning and learning functions live in `src/engine/`, school imports in `src/connect/`, and device persistence in `src/store/`. The engine is deterministic and makes no network or AI calls. The six tasks leave the UI unchanged.

## Planner contract and defaults

- `squeeze(plan, change, opts)` uses Monday 0 through Sunday 6, today 0 by default. Blocks include both endpoints. Deadlines and per-session `beforeDay` exclude the specified day. Linh's Jan 18 test is day 7. Times are minutes from midnight. Supply mastery as a fraction and task metadata on each session. Missing mastery sorts as 1 and missing task scores 0. Ties preserve input order.
- Keep every session on an allowed day unchanged, including its duration. Order only displaced sessions: ones with `beforeDay` first, then ones with a `skill` (reviews), then the rest, each by mastery and catch-up score. The default window is 2–10 pm with 10-minute gaps. Weekday placements prefer 4 pm or later and can start as early as 3:10 pm after school.
- Prefer days that can stay within the 100-minute limit. Avoid a second review with the same course and skill, prefer full duration, then choose the earliest day for a review and the lightest eligible day for anything else. Learned slots break ties. If necessary, shorten the incoming session first, then other displaced work on that day, down to 15 minutes each. Warn if the day still exceeds the limit.
- Placement is greedy. If no eligible gap can accommodate the minimum, keep the session with day and start −1 and a warning. Check these before indexing DAYS.
- `rankSlots` groups by weekday modulo 7 and exact start minute. Prefer completion fraction, then hits, then earlier day and time. Demote at 3 misses. Search by single minutes when preferred times fail. A neighboring minute counts as a different slot. Preferences can yield to capacity.
- Research candidates in `planner.ts` and `data.ts` include the floor, daily limit, gap, miss threshold and slot granularity. School and study hours come from the demo.

## Demo week of Jan 11–17, 2027

With Monday and Tuesday blocked, all 11 sessions fit without warnings. **Bold sessions moved**. Times are local, all pm. This is the output of `squeeze` on `before` with Lab 3 given `beforeDay: 3` and SE given `skill: 'SE'` and mastery 0.41 in the test fixture. The UI must supply these fields.

| Day | Sessions | Minutes |
| --- | --- | ---: |
| Mon | Blocked | 0 |
| Tue | Blocked | 0 |
| Wed | 4:00–4:20 Preview: Unit 5 · 5:00–5:40 Catch-up: Unit 5 HW · **5:50–6:30 Catch-up: Lab 3** | 100 |
| Thu | 4:00–4:30 Review · Binomial · **4:40–5:20 Review · SE** · 8:00–8:20 Vocab review | 90 |
| Fri | 4:00–4:45 Mixed practice · **4:55–5:40 Essay outline** | 90 |
| Sat | 2:00–3:30 Practice test | 90 |
| Sun | **2:00–2:45 Practice set** · 5:00–5:30 Light review | 75 |

Wednesday was the only day available before Lab 3's Thursday deadline. Its two fixed sessions already took 60 minutes, so Lab 3 went from 45 to 40 minutes. The SE review took the earliest day with room. The other two moves landed on the lightest day available at placement time.

Blocking Sunday alone moves only Light review, to Friday from 4:55 to 5:25 pm.

## Learning and reviews

- `learning.ts` holds provisional `weights`. Catch-up score multiplies grade weight by urgency and by (1 + 0.5 × dependent topics). Urgency is 1 / (1 + days left), or 1.5 overdue. Revisit these weights with evidence.
- `updateMastery` starts at 0.3. Move toward the observed outcome by 20% of the error for wrong, 14% for sure correct and 3.5% for unsure correct. Round to hundredths. Unsure gains stop at 0.59 and preserve an already higher score. The weak threshold is 0.6.
- Keep one card per skill. `nextReview` disables fuzz and short-term learning in ts-fsrs. Wrong maps to Again, unsure correct to Hard, sure correct to Good.
- `reviewSessions` takes student-local wall time encoded in UTC fields, including card dates. It plans this week only. Weak skills below 0.6 get priority before an exam this week or next Monday, even if due later. Supply busy sessions. An impossible required review produces a warning. Ordinary reviews without room stay on their cards for the next run.

## Questions and pretests

- `generateQuestion(template, seed)` draws integer inputs inclusively. Standard error uses n 9–25 and s 4–15. Z uses μ 40–80, σ 2–10 and x offset ±1–15. Binomial uses n 10–50 and p 0.6, 0.7 or 0.8 to avoid collisions. Each choice carries the common mean for binomial and its proposed SD as value.
- Keep the first 3 distinct mistakes after rounding to hundredths (minimum difference 0.01), then shuffle all 4 options. Reversing subtraction duplicates the sign flip, so the first tag wins. SE variance is a fallback. `diagnose(question, choice)` returns the selected rule and ID plus absolute distance from the rounded correct value. Correct answers have null tags and zero distance.
- The seeded generator uses multiplier 1664525 and increment 1013904223 modulo 2^32. `pickPretest(templates, beforeDay, seed)` cycles through distinct supplied templates, stepping the seed by 0x9e3779b9. Pass its 15-minute, 3-question session to squeeze. No unit curriculum is inferred.
- Open questions for future evaluation include whether to group nearby times, how to calibrate mastery by skill, and which templates belong to each unit. No research calibration, UI integration, merge or deployment was performed.

## Earlier planner verification

On the old planner at `3310eb6`, both new regression tests failed. It reported 11 moves in both cases.

```text
npm test -- -t blocking
 FAIL  src/engine/planner.test.ts > blocking Sunday moves only the Sunday session
AssertionError: expected [ 'se', 'lab', 'set', 'essay', …(7) ] to deeply equal [ 'light' ]
 FAIL  src/engine/planner.test.ts > blocking Mon and Tue moves only four sessions across four days within budget
AssertionError: expected [ 'binom', 'essay', 'hw', 'lab', …(7) ] to deeply equal [ 'essay', 'lab', 'se', 'set' ]
      Tests  2 failed | 10 skipped (12)
```

After the fix, TypeScript and the production build passed. The full suite includes the demo, tight-window and overflow tests, plus 600 seeded questions.

```text
npm test
 Test Files  3 passed (3)
      Tests  16 passed (16)
```

### Earlier session-loss check

Before changing the scheduling rules, the original test caught a deliberate session drop. The original implementation was restored after this check.

```text
 FAIL  src/engine/planner.test.ts > demo keeps all 11 sessions after Mon and Tue are blocked
AssertionError: expected [ { id: 'lab', day: 2, …(6) }, …(9) ] to have a length of 11 but got 10
```

## Task 1. Mastery and timing

All three replacement tests failed before the change. Starting at 0.41, wrong now gives 0.33, sure correct 0.49 and unsure correct 0.43. After 100 unsure correct answers the score is 0.59. A new card reviewed Jan 11 at 4 pm returns at 4 pm on Jan 12, 13 or 14 for Again, Hard or Good respectively.

## Task 2. Practice

All three new tests failed before implementation. `toView(generateQuestion('se', 42, { n: 36, s: 12 }))` gives A 0.33, B 2.03, **C 2**, D 12. The worked lines from the three fixtures are

- SE = s ÷ √n = 12 ÷ √36 = 2
- z = (x − μ) ÷ σ = (74 − 60) ÷ 7 = 2
- Mean = 20 × 0.6 = 12, SD = √(20 × 0.6 × (1 − 0.6)) ≈ 2.19

## Open questions

- Practice uses ordered `{ k, v, rule }` choices, so the view preserves those names. Binomial choices add `mean` alongside the SD in `v`. The seed still controls order with fixed inputs. Inputs that cannot produce four distinct choices throw a RangeError.
- Manual edits snap supplied start and duration to the nearest 15 minutes and preserve omitted fields. Pass blocked weekday indices as the final argument to add or move. Reject edits that snap outside study hours.

## Task 3. Manual calendar edits

Three new tests failed before implementation. Moving Essay outline to Wed 4 pm returns “Overlaps Preview: Unit 5.” At 7 pm it succeeds with “Wed has 105 minutes, above your 100-minute limit.” A 3:10 pm start snaps to 3:15 pm. A 43-minute duration snaps to 45 and can end exactly when the 4 pm session begins.

## Task 4. Missed work and catch-up

All three new tests failed before implementation. With `demoWeek`, Tue 3 pm and missed IDs se and lab, Lab 3 goes to Wed 5:50–6:30 pm before Thursday's deadline. SE goes to Thu 4:40–5:20 pm, the earliest remaining day with room. Nine sessions stay fixed. No warnings. At Sun 9:50 pm an unplaceable SE review remains in the plan with a warning.

On an empty plan at Tue 3 pm the overdue Quiz scores 15 (grade weight 5, two dependent topics) and lands Tue 4 pm. Notes scores 1.5 (grade weight 1, zero dependent topics) and lands Wed 4 pm.

### Open questions

- Both functions in `planner.ts` take `now` as a Slot, e.g. `{ day: 1, start: 900 }`. Earlier unaffected sessions stay put. Pass the selected late tasks with unique IDs and durations. Their due days affect ranking, never a hard cutoff for overdue work. Read `ranked` for each task's score and reason.

## Task 5. School imports

Parser choices before implementation: use ical.js for iCalendar content lines, unfolding and embedded time zones, Temporal for named time zones without embedded definitions, and csv-parse for CSV quoting. No matching parsers or sample feeds were present in the project. The PowerSchool-style CSV is a mock format for tests, with no official student export assumed.

All five import tests failed before their fixes. The fictional feed yields Lab 3 report (Chemistry, Jan 14 at 4 pm New York time, 21:00 UTC) and Vocabulary quiz (Spanish, all day Jan 15). The later lab revision wins even when listed first. The cancelled draft disappears. The invalid entry reports “missing: Missing due date”. A separate malformed event test still recovers a neighboring 3 pm UTC+7 quiz at 08:00 UTC.

The mock CSV yields Chemistry 92, “Literature, AP” with no grade, and Spanish 87. Omitting Grade reports “Missing column: Grade”. Merging the two feeds yields three assignments. Lab 3 and Vocabulary quiz each list PowerSchool and Schoology. Essay outline lists PowerSchool only.

### Open questions

- `src/connect/imports.ts` accepts a complete VEVENT snapshot. Select revisions by UID, SEQUENCE, then LAST-MODIFIED or DTSTAMP. This does not expand recurrences or synchronize separate snapshots. Use DUE or DTSTART and take the course from X-COURSE, CATEGORIES or a leading [Course] in SUMMARY. Floating times use X-WR-TIMEZONE, then the caller's zone or UTC. All-day dates have no invented time.
- The mock CSV requires Course and numeric or blank Grade. Assignment and DueDate (YYYY-MM-DD) are optional. Merge equal course, title and local due date ignoring outer whitespace and case. Preserve the first timed value. Different spellings or dates remain separate.

## Task 6. Device storage

Use the browser's localStorage and built-in JSON parser for one versioned snapshot. Validate the saved shape and reconstruct dates only in date fields. A single setItem replaces the snapshot after checking both the old contents and the replacement.

All four new tests failed before their fixes. A version 1 export contains 11 sessions, one answer, one SE card and one history entry. On load the answer and last review are Date objects for 2027-01-11T16:00:00.000Z. The next review is 2027-01-14T16:00:00.000Z. Invalid JSON, invalid records and unknown versions prevent overwrites. Deletion removes only the Semita key. A second round trip using Node's file-backed Web Storage also passed.

### Open questions

- `save(snapshot)` stores one profile in `semita.study`. Use a record of cards keyed by skill, an array of answers with optional skill and timestamp `at`, a plan and a history array. `load()` returns null before the first save or after `deleteAll()`. `exportAll()` returns the validated JSON string, or the JSON literal `null` when empty. Recovery from a corrupt save requires explicit deletion or manual repair. No migration or cloud sync is included.

## Final verification for the six tasks

```text
npm test
 Test Files  8 passed (8)
      Tests  36 passed (36)
npx tsc -b     passed
npm run lint   passed
npm run build  passed
```
