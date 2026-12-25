# <img src="public/favicon.svg" width="36" alt=""> Semita

Semita is a free study planner for high school students. When you lose a day or an evening, it moves the unfinished work to open times. It is live at [semita.ryanguyen.com](https://semita.ryanguyen.com).

I built it for the ForgeHacks hackathon (December 2026, AI + Education track). I'm Ryan, a Grade 11 student, and this is my first hackathon.

Semita is Latin for a path. The logo is an open book with an S-shaped path.

![The demo week before and after two busy days: four sessions moved, one shortened, all eleven kept](docs/screenshots/squeeze.png)

## Start using it

Without signing in, you see a demo week for Linh, a made-up student, with the clock fixed at Monday, January 11, 2027, 4:00 PM. Try this:

1. Open [semita.ryanguyen.com](https://semita.ryanguyen.com) and go to Plan.
2. Press "I'm busy...". The box already says "I'm busy the next 2 days".
3. Press "Squeeze my week". Four sessions move, one gets shorter and all 11 stay.
4. Tap a moved session to read why it landed there, or press "Undo squeeze".

For your own classes, sign in with Google. Without the extension, "Courses & accounts" also imports Schoology calendars (.ics) and assignment CSVs.

## What you can do

### Planning and homework

Click a calendar session to see its kind, source and reason, plus links to any videos, notes and practice. A locked time stays put through re-planning and busy times, until you mark it missed or a new week starts.

If you can't study, type something like "busy tomorrow 4 to 6", or pick the days. After you sign in, you can block picked days all day or for the same hours on each, and "My week" holds your study hours and daily limit, plans homework and topics, and previews a re-plan.

You can filter the homework table by class and type. Microeconomics and Macroeconomics can be one class with two semesters in "Courses & accounts", and separated again.

### Daily plans

Signed-in students can paste a teacher's plan, or give its Google Docs or Sheets link and press "Read from Google". Pasting still works if a school blocks third-party apps. An AI model picks out the homework and tests, and you choose what to add. Items start ticked unless a second word check alone found them or the date is a guess. Semita reads the date column that matches your PowerSchool block, if one does. "What the AI read" shows the text it was given. For a plan with no class ahead, Semita usually skips the AI and says when it ended.

"Check all plans" rereads linked Google plans without AI and shows which changed; some need "Read from Google" once. Today and Daily plans remind you when a linked plan goes 7 days without a check. Pressing "Review" on a changed plan reads it again with AI, the only time a check leads to AI.

![The demo's sample daily plan, with each item it found, the line from the plan and the date](docs/screenshots/daily-plan.png)

### Practice

AP Chemistry, Microeconomics, Macroeconomics and Statistics have topic maps from College Board's course pages: 26 units and 224 topics, each with at least one video.

171 of the 224 topics have practice questions. For 44, code works out the questions and each wrong choice names the mistake behind it, though each topic repeats one kind of question with new numbers. Another 127 topics have 382 questions copied from five sources that allow it, including 65 where you check your own answer. Topics without questions point to Khan Academy.

They come from New York State Regents exams, University of West Georgia chemistry questions, a York University macroeconomics test bank, the University of Victoria's Principles of Microeconomics and OpenIntro's Advanced High School Statistics ([notices](public/THIRD-PARTY-NOTICES.txt)).

![AP Chemistry Unit 6 in the demo, with the planned time or "Next week" beside each topic](docs/screenshots/unit.png)

### School sites

A Chrome extension, downloaded from "Courses & accounts" after sign-in, reads Schoology and PowerSchool while you are signed in there: courses, grades and grade history, assignments and scores, absences and tardies, class periods and rooms, teachers' names and emails, and links to course materials. Grade history shows one table per school year, and courses can be hidden. Semita adds nothing from a site signed in differently from your week unless you press "This is me". The extension is not in the Chrome Web Store. PowerSchool's terms, which cover Schoology too, do not allow automated data collection without written permission, so ask your school beforehand ([extension notes](extension/README.md)).

### Only in the demo

The demo has sample emails, a sample notes page and a planned review on standard error. Signed-in accounts have no Inbox or Notes tab, and Gmail is not connected.

![The demo Inbox: the sentence that moves a test is highlighted, next to the sessions that would change](docs/screenshots/inbox.png)

## Your data and privacy

Without signing in, your week stays in your browser. When you sign in, your courses, plan, deadlines, events, grades, notes and practice answers are also saved in a Supabase database in Singapore. If you use the extension, what it reads, including your teachers' names, emails and rooms, is saved there too. Your name at school stays in that browser. Database rules keep students out of each other's data, but I own the database, so I can technically see it.

Google gives Semita your name, email, picture link and account number, and Supabase keeps sign-in records that can include your IP address.

On the website, the only text sent to AI is a daily plan you paste or read from Google. Up to 9,000 characters (dated lines at the top, then your last class to the end) go to an open model, Gemma 4 26B, on Cloudflare. Email addresses, links that start with http and names written like "Ms. Lee" are removed before sending. Other names stay in. Semita keeps no copy of the text, but your week keeps the lesson titles, the work found and the link. Cloudflare says it does not store the text or train on it.

For a linked plan, Google asks once for access to just the files you choose (drive.file), which you confirm in Google's window. Your browser reads the file, and that permission never reaches Semita's server.

YouTube supplies video thumbnails, and its player loads on play or preview.

In Settings you can export your data, delete it on all your devices or delete your account. After account deletion, other signed-in devices keep their copy until you sign out there. Disconnecting the extension in "Courses & accounts" deletes what it read, but the courses and due dates you already added stay.

## How it works

The app uses React, TypeScript, Vite and Tailwind. The planner is ordinary code with no AI, so the same input gives the same plan:

- Work with a deadline is placed before skill reviews, and both before the rest.
- A session with a due date goes on an earlier day.
- Sessions are 10 minutes apart, end by 10 PM and can shrink to no less than 15 minutes to fit.
- A day over your limit (100 minutes unless you change it) gets a warning, and a session with no room is listed as "No free slot".

Sessions on other days usually stay put. They can move if a test moves earlier, you mark them missed or you press "Re-plan my week". The planner works one week at a time, so topics that don't fit wait for the next. Review dates come from the FSRS spaced repetition algorithm (ts-fsrs). Copied questions use their source's answers, and code computes the rest.

For signed-in students, opening Semita on a new day also moves missed sessions to free times at full length, with Undo until you reload or change your week. Overdue homework may pass the daily limit. Locked, ticked and handed-in work stays, and a class's equal-length topics keep their order. A session with no room waits until room opens or Monday. Nothing moves while your newest save can't be read.

On the website, Gemma labels the lines of daily plans, up to 20 plans per student per day. Semita reads Google files while you are there, never in the background. On your own Mac, Ministral 3 14B (Apache-2.0) reads emails, unusual busy sentences and photos of notes, and drafts questions. Code checks its answers, and you confirm before your week changes. The demo replays its recorded answers, mistakes included.

## How accurate the AI is

From [ai/RESULTS.md](ai/RESULTS.md). The material for these tests is made up. The sets are small. An AI agent wrote the plan cases and judged which question answers were right.

| Task | Model | Result on cases set aside for testing |
|---|---|---|
| 4 sets of whole-term class plans, scored before fixes | Gemma | 19 of 20, 17 of 20, 9 of 20 and 17 of 18 tests; 61 of 75, 60 of 74, 19 of 68 and 74 of 77 other items |
| 24 harder emails | Ministral | 10 of 10 trick emails, 10 of 14 ordinary ones |
| 40 mostly short, plain emails | Ministral | 40 of 40 |
| Busy sentences | Ministral | 5 of 5 |
| Lines of notes on test pages | Ministral | 24 of 25 |
| Drafted questions passing code checks | Ministral | 15 of 16 (14 had one clearly right answer) |

After fixes, all 50 made-up class plans gave 127 of 129 tests and 431 of 437 other items, with 36 extra items. They are no longer unseen. The email and busy-sentence rows were not rerun after their code and prompt changed. The 40 plain emails may be easier than real mail, and the notes pages use handwriting-style fonts, so real handwriting is untested.

The original question prompt got 4 of 8 questions past the checks. Of all 27 questions that passed, 2 had a second defensible answer. The earlier email reader handled 1 of 3 hidden instructions correctly, and once obeyed one and reported a false test move. Checking that a quoted line is in the email cannot catch that, so the newer reader removes such lines before it reads.

## Limits

- No student has used Semita for real studying yet, and I have not measured whether it helps anyone learn.
- If you free up a day again, a shortened session does not get its old length back.
- When signed in, Semita can't read unusual ways of saying you're busy, so you pick the dates.
- 53 of the 224 topics have no practice questions, and 56 have only one or two copied ones. A copied question may sit under the wrong topic. Most have no explanation.
- The extension's reading code has been tried on one real school, and the installed extension by one student.
- The phone layout and "Read from Google" have not been tried on a real phone, and screen readers are not tested.
- "Read from Google" and "Check all plans" have been tested with stand-in Google servers, and Google's sign-in window was checked to open. No real teacher document has been read through it yet.
- In a Google Doc, a list item that starts with a date is read as a new class day. In a Google Sheet, Semita looks at up to 12 tabs and reads one, normally the one the link opens, and tells you which. A plan split over tabs is not joined.
- Updating a daily plan offers new work and moved dates for you to choose. It does not remove work the teacher took out. With Micro and Macro as one class, an update that moves dates in both old plans can leave some work twice.
- In a plan with a row for each date, Semita names up to five coming dates with text it could not read, apart from days off. A list gets no such note.
- A daily plan's lines for another group can show up. Semita drops them when PowerSchool gives your block and the plan labels yours and others, as in "G Block".
- Week or month grid plans are often refused because Semita can't place their dates. On public plans from 32 other teachers, judged on month and day, it read 12 right, 2 partly right and refused 18. A plan from a past school year can be read as this year's.
- In the demo and private copy, adding the same file again brings back work that an email had moved.

## Run your own copy

You need Node.js 22.12+ (22 line), 24, or 26+.

```sh
git clone https://github.com/RaynNguyen/semita.git
cd semita
npm install
npm run dev
```

Open it, normally at http://localhost:5173. `npm test` runs unit tests; `npm run build` type-checks and builds.

The repository holds no keys, so a copy run this way is the demo, without sign-in or Read from Google. Accounts need your own Supabase project and Google sign-in, with these values in `.env.local`, which git ignores:

```sh
VITE_SUPABASE_KEY=...    # your Supabase project's publishable key
VITE_GOOGLE_CLIENT=...   # your Google sign-in client ID
VITE_GOOGLE_KEY=...      # a Google browser key limited to the Picker API and to your site
```

Put your own project address in `src/auth.ts`, `worker/index.ts` and `public/_headers`, give the plan reader the same key with `npx wrangler secret put SUPABASE_KEY`, and run `supabase/migrations/` in order. Before you deploy, put your domain in `wrangler.jsonc` and in the extension's `manifest.json`, `background.js` and `popup.html`.

The optional local AI needs an Apple silicon Mac, Python 3.12 and a model download of several gigabytes.

```sh
python3.12 -m venv ai/.venv
ai/.venv/bin/pip install -r ai/requirements.txt
ai/.venv/bin/hf download mlx-community/Ministral-3-14B-Instruct-2512-4bit
ai/serve.sh
```

Run it next to `npm run dev`. For your own questions and real dates, see [the private copy guide](docs/PRIVATE-COPY.md).

At the last run, on December 25, the unit tests gave 1,409 passes and 1 expected failure in 103 files; that failure is the file bug under Limits. The 25 browser test runs had no failures, with 1,119 checks counted. The `e2e/` tests need Playwright and those three values set to anything.

## Who made it and how

I chose the idea, the features and the rules. Claude Code wrote most of the code, and OpenAI Codex wrote much of the first planning engine, the first file parsers and the first storage code. Claude and Codex also did most of the testing. See [BUILD-LOG.md](BUILD-LOG.md).

Before the hackathon I had a private AP practice site and tools that collect my own school data. Those tools are not in this repository. The extension was written during the event and uses what those tools had shown about how the school pages work.

## Licence

[MIT](LICENSE), for the code. [THIRD-PARTY-NOTICES.txt](public/THIRD-PARTY-NOTICES.txt) lists licences for copied questions, third-party code and fonts.

College Board owns the AP trademark. Semita has no affiliation with College Board, Khan Academy, Schoology, PowerSchool, Google or the YouTube channels it lists. The copied questions' authors and organizations do not endorse Semita.
