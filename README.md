# Semita

A study planner that rebuilds your week when life gets in the way. Say "I'm busy the next 2 days" and it moves what has to move, keeps every session, and tells you why each one landed where it did. Built for ForgeHacks December 2026, AI + Education track.

**This is a demo.** Linh, the emails, the grades and the school files are fictional, and the clock is fixed at Monday, January 11, 2027, 4:00 PM. Gmail, Google Calendar, Schoology and PowerSchool are not connected: setup and Courses & accounts read files you give them, and the emails are samples or text you paste.

## Run it

```sh
npm install
npm run dev
```

The AI is optional and needs an Apple silicon Mac: see [ai/README.md](ai/README.md). Without it you can still plan, practice, and add deadlines by hand.

## Use it for your own classes

`npm run me` (or double-clicking `Semita.command` on a Mac) opens a second Semita at `localhost:5192` with today's real date and your own questions. It keeps its own data, separate from the demo.

It reads `private/me.json`, which git ignores and no build includes:

```json
{
  "exam": "2027-05-11",
  "noSchool": [["2026-12-21", "2027-01-01"]],
  "skills": ["Probability"],
  "items": [{ "id": "p1", "skill": "Probability", "stem": "<p>Question</p>", "choices": ["A", "B", "C", "D"], "answer": "B", "explain": "<p>Why</p>", "source": "Unit 3 test, Q1", "note": "" }]
}
```

**Videos** lists YouTube channels for each AP class (`src/channels.ts`). Every channel page was opened on December 22, 2026; classes with no channel worth recommending say so. Semita is not affiliated with these channels or with College Board, which owns the AP trademark.

**Courses & accounts** is where you list your courses (type any name) and bring in schoolwork. In the demo it reads files. In your own copy it connects:

- **Google Calendar** uses the calendar's private link. Semita plans around events and cannot change them. The link is kept in `~/.config/semita/connections.json`, outside this project, and is sent only to Google.
- **Schoology** and **PowerSchool** use tools you already have. `private/tools.json` names, for `schoology` and `powerschool`, the command to `run`, its `cwd` and the Markdown `file` it writes. Opening Semita reads the file; **Update** runs the command first. `src/connect/tools.ts` shows the format it reads. Semita keeps due dates, courses and grades, not teacher names.

Every skill needs at least one question. `stem`, `choices` and `explain` are shown as HTML, so only use questions you trust. The exam is an AP Statistics exam for now. Each Monday, unfinished work gets a new time and reviews that are due join the week.

## What it does

- **Plan:** a week you can add to, drag, resize and squeeze. Each moved session has a "Why here?" note.
- **Practice:** eight standard error questions. Code writes them and computes the answers, and each wrong choice stands for a known mistake. A finished review is marked done and the next one goes into the plan.
- **Inbox:** the AI finds tests and deadlines in an email and highlights the sentence it used. Nothing changes until you confirm.
- **Notes:** the AI copies a photo of your notes and drafts questions from it, marked "may be wrong".
- **Today, setup, settings:** what is next, late work in order, file import, backup, restore and delete. Setup also offers two choices: a start sentence on Today, and mistakes explained by diagram or text. The evidence for start sentences is mixed for high schoolers, so it is off unless you turn it on, and Semita never labels you as a type of learner.

## How it decides

The AI only reads. Scheduling is plain code in `src/engine/`: deadline work goes first, then reviews by weakest skill, then everything else on the lightest day, with a warning above 100 minutes. Review dates come from [FSRS](https://github.com/open-spaced-repetition/ts-fsrs).

Your week, answers and settings stay in this browser's storage, and the AI runs on your own computer.

## Limits

- The demo has one week, one practice skill and four courses. Your own copy plans one week at a time and practices one subject, AP Statistics. The layout is made for a computer, not a phone.
- On our small test, the AI read 10 of 12 unseen emails exactly and was fooled by hidden instructions in some. Full results, including failures: [ai/RESULTS.md](ai/RESULTS.md).
- The mastery percentages come from a simple formula that has not been tested with students.

## Checks

`npx vitest run` runs the unit tests and `npm run build` type-checks and builds. Design rules are in [DESIGN.md](DESIGN.md), engine rules in [ENGINE-NOTES.md](ENGINE-NOTES.md).
