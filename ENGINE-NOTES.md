# Semita engine

All functions live in `src/engine/`. Shared types are in `types.ts`. No network, AI, storage or UI calls. The existing demo arrays illustrate one fixed week. They cannot respond to changed availability, so the engine computes a new plan from `before`. The UI remains separate.

## Planner contract and defaults

- `squeeze(plan, change, opts)` uses Monday 0 through Sunday 6, today 0 by default. Blocks include both endpoints. Deadlines and per-session `beforeDay` exclude the specified day. Linh's Jan 18 test is day 7. Times are minutes from midnight. Supply mastery as a fraction and task metadata on each session. Missing mastery sorts as 1 and missing task scores 0. Ties preserve input order.
- The default window is 840–1320 (2–10 pm). Weekdays start no earlier than 910 (3:10 pm). The gap is 10 minutes. Above 100 minutes per day (`DAY_LIMIT` in `data.ts`), warn and keep the work. Blocking Mon and Tue keeps all 11 sessions and flags Wednesday. The schedule can differ from the hand-authored `after` fixture.
- Try full duration, then a 15-minute floor and 20 binary-search steps for a shared factor between 0 and 1. Round down to whole minutes and enforce the floor. If even the floor fails, retain unplaced IDs with day and start −1 and a warning. Check these before indexing DAYS. Placement is greedy and can miss a feasible packing. The daily warning alone never triggers shortening.
- `rankSlots` groups by weekday modulo 7 and exact start minute. Prefer completion fraction, then hits, then earlier day and time. Demote at 3 misses. Search by single minutes when preferred times fail. A neighboring minute counts as a different slot. Preferences can yield to capacity.
- Research candidates in `planner.ts` and `data.ts` include the floor, daily limit, gap, miss threshold and slot granularity. School and study hours come from the demo.

## Learning and reviews

- `learning.ts` holds provisional `weights`. Catch-up score multiplies grade weight by urgency and by (1 + 0.5 × dependent topics). Urgency is 1 / (1 + days left), or 1.5 overdue. Revisit these weights with evidence.
- `updateMastery` takes the previous probability for one skill. BKT starts at 0.3, learning 0.1, slip 0.1, guess 0.25 for four options. An unsure correct answer uses 0.5 guess. A single such answer from the initial prior stays below 0.6. Repeated evidence can cross that threshold. Calibrate priors, confidence and the weak cutoff against student data.
- Keep one card per skill. `nextReview` uses ts-fsrs defaults with fuzz disabled. Wrong maps to Again, unsure correct to Hard, sure correct to Good. No custom review intervals. Confidence affects the rating and mastery, with no separate confidence sort.
- `reviewSessions` takes student-local wall time encoded in UTC fields, including card dates. It plans this week only. Weak skills below 0.6 get priority before an exam this week or next Monday, even if due later. Supply busy sessions. An impossible required review produces a warning. Ordinary reviews without room stay on their cards for the next run.

## Questions and pretests

- `generateQuestion(template, seed)` draws integer inputs inclusively. Standard error uses n 9–25 and s 4–15. Z uses μ 40–80, σ 2–10 and x offset ±1–15. Binomial uses n 10–50 and p 0.6, 0.7 or 0.8 to avoid collisions. Each choice carries the common mean for binomial and its proposed SD as value.
- Keep the first 3 distinct mistakes after rounding to hundredths (minimum difference 0.01), then shuffle all 4 options. Reversing subtraction duplicates the sign flip, so the first tag wins. SE variance is a fallback. `diagnose(question, choice)` returns the selected rule and ID plus absolute distance from the rounded correct value. Correct answers have null tags and zero distance.
- The seeded generator uses multiplier 1664525 and increment 1013904223 modulo 2^32. `pickPretest(templates, beforeDay, seed)` cycles through distinct supplied templates, stepping the seed by 0x9e3779b9. Pass its 15-minute, 3-question session to squeeze. No unit curriculum is inferred.
- Open questions for future evaluation include whether to group nearby times, how to calibrate mastery by skill, and which templates belong to each unit. No research calibration, UI integration, merge or deployment was performed.

## Verification

Temporarily returned `result.slice(1).sort(...)` from squeeze. The focused test failed as expected.

```text
npm notice run semita@0.0.0 test
npm notice run vitest run -t demo keeps

 RUN  v5.1.2 /Users/student/code/semita-engine

 ❯ src/engine/planner.test.ts (6 tests | 1 failed | 5 skipped) 4ms
   × demo keeps all 11 sessions after Mon and Tue are blocked 4ms

⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯

 FAIL  src/engine/planner.test.ts > demo keeps all 11 sessions after Mon and Tue are blocked
AssertionError: expected [ { id: 'lab', day: 2, …(6) }, …(9) ] to have a length of 11 but got 10

- Expected
+ Received

- 11
+ 10

 ❯ src/engine/planner.test.ts:10:16
      8|   const result = squeeze(before, block)
      9|   const { plan, warnings } = result
     10|   expect(plan).toHaveLength(11)
       |                ^
     11|   expect(plan.map(s => s.id).sort()).toEqual(before.map(s => s.id).sor…
     12|   expect(result).toEqual(squeeze(before, block))

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/1]⎯


 Test Files  1 failed | 2 skipped (3)
      Tests  1 failed | 10 skipped (11)
   Start at  11:11:23
   Duration  92ms (transform 47%, import 39%, tests 7%, worker 7%)

```

Restored the original file and verified a clean planner diff. The full suite includes 600 seeded questions and the last available pre-exam slot regression. TypeScript and the production build passed.

```text
npm notice run semita@0.0.0 test
npm notice run vitest run

 RUN  v5.1.2 /Users/student/code/semita-engine


 Test Files  3 passed (3)
      Tests  11 passed (11)
   Start at  11:11:24
   Duration  110ms (tests 53%, import 30%, transform 11%, worker 6%)

```
