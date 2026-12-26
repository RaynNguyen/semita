# <img src="public/favicon.svg" width="36" alt=""> Semita

It's hard to keep my schoolwork organized. Homework is on Schoology, grades are on PowerSchool, and my teachers put class plans in Google Docs and Sheets.

Semita puts your schoolwork in one dashboard. It's a free website for high school students, live at [semita.ryanguyen.com](https://semita.ryanguyen.com). The Today page shows what to study next, how many days are left before a test and what's late. Homework and tests are in one list. When you add a teacher's class plan, AI finds the homework and tests in it, and you choose what to keep.

In AP Chemistry, Microeconomics, Macroeconomics and Statistics, you can see how many topics you need to catch up on. If you want to get ahead, open a unit, watch its videos and plan it. Every topic has practice questions. If you're busy for a few days, say which ones and the sessions on those days move.

I'm Ryan, a Grade 11 student. I built Semita for the ForgeHacks hackathon (December 2026, AI + Education track), and it's my first hackathon. Semita is Latin for a path. The logo is an open book with an S-shaped path.

![The demo's Today page with the next study session, the AP Statistics Unit 4 test in 7 days, the minutes planned for each day, and AP Chemistry falling behind with Lab 3 and Unit 5 HW](docs/screenshots/today.png)

## Start using it

You can try the demo without an account. It shows a week for Linh, a made-up student, with the clock fixed at Monday, January 11, 2027, 4:00 PM.

1. Open [semita.ryanguyen.com](https://semita.ryanguyen.com) and read Today. It shows the next study session, how many days are left before the Unit 4 test, the minutes planned for each day and that AP Chemistry is falling behind.
2. Go to Homework. It's one list by due date, and you can filter it by class and type. "Plan time" books a study time before something is due.
3. Go to Classes and open AP Chemistry. It says "2 topics to catch up".
4. Open Unit 6 and press "Plan this unit". On a fresh demo week, 5 of the 9 topics fit.
5. Go to Plan and press "I'm busy...". The box already says "I'm busy the next 2 days".
6. Press "Squeeze my week". The sessions on those two days move to free times on other days, and none is deleted. Tap a moved session to read why it landed there, or press "Undo squeeze".

For your own classes, sign in with Google. You get your own empty week, saved online. Without the extension, "Courses & accounts" also imports Schoology calendars (.ics) and assignment CSVs.

## What you can do

### Homework

Homework and tests are in one list by due date, with overdue work at the top. You can filter it by class and type. "Plan time" books 45 minutes before something is due.

### Classes and practice

To catch up, set the topic your class is on. Semita counts the topics you still have to catch up on, or how far ahead you are. To get ahead, open a unit and press "Plan this unit". You can join Microeconomics and Macroeconomics into one class.

AP Chemistry, Microeconomics, Macroeconomics and Statistics have topic maps from College Board's course pages: 26 units and 224 topics, each with at least one video.

All 224 topics have practice questions. For 44, code works out the questions and each wrong choice names the mistake behind it, though each topic repeats one kind of question with new numbers. Another 127 topics have 382 questions copied from five sources that allow it, including 65 where you check your own answer. Claude wrote 106 for the 53 topics no source covered (48 Chemistry, 24 Microeconomics, 4 Macroeconomics, 30 Statistics), marked "Written by AI". A second Claude agent answered them without the key; no teacher checked them. Semita's own AI never gets these questions.

The copied questions come from New York State Regents exams, University of West Georgia chemistry questions, a York University macroeconomics test bank, the University of Victoria's Principles of Microeconomics and OpenIntro's Advanced High School Statistics ([notices](public/THIRD-PARTY-NOTICES.txt)).

![AP Chemistry Unit 6 in the demo, with videos for each topic and a study time or "Next week" beside it](docs/screenshots/unit.png)

### Daily plans

Signed-in students can paste a teacher's plan, or give its Google Docs or Sheets link and press "Read from Google". Pasting still works if a school blocks third-party apps. An AI model picks out the homework and tests, and you choose what to add. Items start ticked unless a second word check alone found them or the date is a guess. "What the AI read" shows the text it was given.

"Check all plans" rereads linked Google plans without AI and shows which changed; some need "Read from Google" once. Today and Daily plans remind you when a linked plan goes 7 days without a check. Pressing "Review" on a changed plan reads it again with AI, the only time a check leads to AI.

![The work found in the demo's sample AP Chemistry daily plan, with dates, lines from the plan and boxes to choose what to keep](docs/screenshots/daily-plan.png)

### School sites

A Chrome extension, downloaded from "Courses & accounts" after sign-in, reads Schoology and PowerSchool while you are signed in there: courses, grades and grade history, assignments and scores, absences and tardies, class periods and rooms, teachers' names and emails, and links to course materials. Semita adds nothing from a site signed in differently from your week unless you press "This is me". The extension is not in the Chrome Web Store. PowerSchool's terms, which cover Schoology too, do not allow automated data collection without written permission, so ask your school beforehand ([extension notes](extension/README.md)).

### Planning and busy days

Click a calendar session to see its kind, source and reason, plus links to any videos, notes and practice. A locked time stays put through re-planning and busy times, until you mark it missed or a new week starts.

If you can't study, type something like "busy tomorrow 4 to 6", or pick the days. After you sign in, you can block picked days all day or for the same hours on each, and "My week" holds your study hours and daily limit, plans homework and topics, and previews a re-plan.

![The demo week before and after two busy days, where four sessions moved, one got shorter and all eleven were kept](docs/screenshots/squeeze.png)

### Only in the demo

The demo has sample emails, a sample notes page and a planned review on standard error. Signed-in accounts have no Inbox or Notes tab, and Gmail is not connected.

![The demo Inbox, with the sentence that moves a test highlighted next to the 3 sessions that would change](docs/screenshots/inbox.png)

## Before you use it

Semita is a student hackathon project, offered as it is, with no guarantee that it's right or always online. These notes are not legal advice.

- **School rules:** follow your school's rules for technology, data and AI. If your school says no, don't use Semita for its data.
- **The extension:** PowerSchool's terms, which also cover Schoology, do not allow automated data collection without written permission. Get your school's permission before you use it, and only connect your own account. The demo, pasting a plan and typing in homework work without it.
- **Age and parents:** Semita is not meant for children under 13. If you are under 18, ask a parent or guardian before you sign in. Google and your school may set a higher age.
- **Privacy laws:** no lawyer has reviewed Semita, and I have not checked it against student privacy laws in every country. A school should do its own review before asking students to use it.
- **Other people's information:** a class plan is your teacher's work. Ask before you paste or link one, and take out private details about teachers and classmates first, because the text goes to an AI model.
- **Check the AI:** it can miss a test or get a date wrong. Your teacher and your school's own sites are the ones to trust for due dates, tests and grades.
- **Honest work:** the questions are for practice. They are not official AP questions. Don't use Semita during a test or where your teacher doesn't allow AI.
- **Videos and Google:** the videos belong to their YouTube creators, and [YouTube's terms](https://www.youtube.com/t/terms) and [Google's privacy policy](https://policies.google.com/privacy) apply when you play one or sign in.
- **Copied questions:** each source keeps its own licence. The New York State and York University questions may not be used commercially, so read the [notices](public/THIRD-PARTY-NOTICES.txt) before you reuse any.

If something here is yours and you want it changed or removed, or you find a security or privacy problem, [open an issue](https://github.com/RaynNguyen/semita/issues). Issues are public, so leave out personal details.

## Your data and privacy

Without signing in, your week stays in your browser. When you sign in, your courses, plan, deadlines, events, grades, notes and practice answers are also saved in a Supabase database in Singapore. If you use the extension, what it reads, including your teachers' names, emails and rooms, is saved there too. Your name at school stays in that browser. Database rules keep students out of each other's data, but I own the database, so I can technically see it.

Google gives Semita your name, email, picture link and account number, and Supabase keeps sign-in records that can include your IP address.

On the website, the only text sent to AI is a daily plan you paste or read from Google. Up to 9,000 characters (dated lines at the top, then your last class to the end) go to an open model, Gemma 4 26B, on Cloudflare. Email addresses, links that start with http and names written like "Ms. Lee" are removed before sending. Only one word after the title goes, and other names stay in. Semita keeps no copy of the text, but your week keeps the lesson titles, the work found and the link. Cloudflare says it does not store the text or train on it.

For a linked plan, Google asks once for access to just the files you choose (drive.file), which you confirm in Google's window. Your browser reads the file, and that permission never reaches Semita's server.

YouTube supplies video thumbnails, and its player loads on play or preview.

In Settings you can export your data, delete it on all your devices or delete your account. After account deletion, other signed-in devices keep their copy until you sign out there. Disconnecting the extension in "Courses & accounts" deletes what it read, but the courses and due dates you already added stay.

## How it works

The app uses React, TypeScript, Vite and Tailwind. The planner is ordinary code with no AI, so the same input gives the same plan:

- Work with a deadline is placed before skill reviews, and both before the rest.
- A session with a due date goes on an earlier day.
- Sessions are 10 minutes apart, end by 10 PM and can shrink to no less than 15 minutes to fit.
- A day over your limit (100 minutes unless you change it) gets a warning, and a session with no room is listed as "No free slot".

Sessions on other days usually stay put. They can move if a test moves earlier, you mark them missed or you press "Re-plan my week". The planner works one week at a time, so topics that don't fit wait for the next. Review dates come from the FSRS spaced repetition algorithm (ts-fsrs).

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
- 53 topics have only two AI-written questions each, and 56 have only one or two copied ones. A copied question may sit under the wrong topic, and most copied ones have no explanation.
- AI-written questions can be wrong, and the second AI did not see their explanations.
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

You need Node.js 24, or 26+.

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

At the last run, on December 25, the unit tests gave 1,414 passes and 1 expected failure in 103 files; that failure is the file bug under Limits. The 25 browser test runs had no failures, with 1,119 checks counted. The `e2e/` tests need Playwright and those three values set to anything.

## Who made it and how

I chose the idea, the features and the rules. Claude Code wrote most of the code, and OpenAI Codex wrote much of the first planning engine, the first file parsers and the first storage code. Claude and Codex also did most of the testing. Claude also wrote the AI questions. See [BUILD-LOG.md](BUILD-LOG.md).

Before the hackathon I had a private AP practice site and tools that collect my own school data. Those tools are not in this repository. The extension was written during the event and uses what those tools had shown about how the school pages work.

## Licence

[MIT](LICENSE), for the code. [THIRD-PARTY-NOTICES.txt](public/THIRD-PARTY-NOTICES.txt) lists licences for copied questions, third-party code and fonts.

College Board owns the AP trademark. Semita has no affiliation with College Board, Khan Academy, Schoology, PowerSchool, Google or the YouTube channels it lists. The copied questions' authors and organizations do not endorse Semita.
