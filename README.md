# <img src="public/favicon.svg" width="36" alt=""> Semita

Semita is a free study planner for high school students. When you lose a day or an evening, it moves the unfinished work to open times. It is live at [semita.ryanguyen.com](https://semita.ryanguyen.com).

I built it for the ForgeHacks hackathon (December 2026), in the AI + Education track. I'm Ryan, a Grade 11 student, and this is my first hackathon.

Semita is Latin for a path. The logo is an open book with a path cut into it as an S.

![The demo week before and after two busy days: four sessions moved, one shortened, all eleven kept](docs/screenshots/squeeze.png)

## Start using it

Without signing in, you see a demo week for Linh, a made-up student, with the clock fixed at Monday, January 11, 2027, 4:00 PM. Try this:

1. Open [semita.ryanguyen.com](https://semita.ryanguyen.com) and go to Plan.
2. Press "I'm busy...". The box already says "I'm busy the next 2 days".
3. Press "Squeeze my week". Four sessions move, one gets shorter and all 11 stay.
4. Tap a moved session to read why it landed there, or press "Undo squeeze".

For your own classes, sign in with Google and set up your courses. In "Courses & accounts" you can also import a Schoology calendar (.ics) or a CSV of assignments.

## What you can do

You can edit sessions on a weekly calendar and keep a list of homework with due dates. When you can't study, type something like "busy tomorrow 4 to 6", or pick the days.

AP Chemistry, Microeconomics, Macroeconomics and Statistics have topic maps from College Board's course pages: 26 units and 224 topics, each with at least one video. You can plan a unit or mark what you know. 44 of the 224 topics also have practice questions, where each wrong choice names the mistake behind it. Each of those topics repeats one kind of question with new numbers.

![AP Chemistry Unit 6 in the demo, with the planned time or "Next week" beside each topic](docs/screenshots/unit.png)

Signed-in students can give a Google Docs or Sheets link to a teacher's daily plan and press "Read from Google", or paste the plan. A school can block third-party apps for student accounts, and then pasting still works. An AI model picks out the homework and tests. What it found starts ticked, except lines that only a second word check picked up or whose date is a guess. Nothing is added until you press the button. If your PowerSchool block matches one of the plan's date columns, Semita reads that column. Under the result, "What the AI read" shows the text the AI was given, and work due more than three weeks after your next class is in a closed group.

![The demo's sample daily plan, with each item it found, the line from the plan and the date](docs/screenshots/daily-plan.png)

The demo also has things a signed-in account does not: an Inbox of sample emails (Gmail is not connected), a Notes page that turns a sample page into draft questions, and a planned eight-question review on standard error.

![The demo Inbox: the sentence that moves a test is highlighted, next to the sessions that would change](docs/screenshots/inbox.png)

Signed-in students can also download a Chrome extension from "Courses & accounts" that reads from Schoology and PowerSchool while you are signed in there. It takes your courses, grades and grade history, assignments and scores, absences and tardies, class periods and rooms, teachers' names and emails, and links to course materials. It is not in the Chrome Web Store. PowerSchool's terms, which cover Schoology too, do not allow automated data collection without written permission, so ask your school first ([extension notes](extension/README.md)).

## Your data and privacy

Without signing in, your week stays in your browser. When you sign in, your courses, plan, deadlines, events, grades, notes and practice answers are also saved in a Supabase database in Singapore. If you use the extension, what it reads, including your teachers' names, emails and rooms, is saved there too. Your name at school stays in that browser. Database rules stop students from seeing each other's data. I own the database, so I can technically see what is in it.

Google gives Semita your name, email, picture link and account number, and Supabase keeps sign-in records that can include your IP address.

On the website, the only text sent to AI is a daily plan you paste or read from Google. Lines with dates at the top of the plan and the lines from your last class to its end, up to 9,000 characters, go to an open model, Gemma 4 26B, on Cloudflare. Email addresses, links that start with http and names written like "Ms. Lee" are removed first. Other names stay in. Semita does not keep the plan's text, but your week keeps the lesson titles, the work found and the link. Cloudflare says it does not store the text or train on it.

For a linked plan, Google asks once for permission to open only files you choose (Google calls this drive.file), and you confirm the file in Google's own window. Your browser reads the file, and that permission never reaches Semita's server.

Video thumbnails come from YouTube, and its player loads when you play or preview a video.

In Settings you can export your data, delete everything (on all your devices) or delete your account. After you delete the account, another device you signed in on keeps its copy until you sign out there. Disconnecting the extension in "Courses & accounts" deletes what it read, but the courses and due dates you already added stay.

## How it works

The app is React and TypeScript, built with Vite and styled with Tailwind. The planner is ordinary code with no AI, so the same input gives the same plan:

- When sessions have to move, work with a deadline is placed first, then skill reviews, then the rest.
- A session with a due date is placed on a day before that date.
- It leaves 10 minutes between sessions and places nothing after 10 PM.
- A session can be shortened to fit, to no less than 15 minutes.
- A day over 100 minutes gets a warning, and a session that fits nowhere stays listed as "No free slot".

Sessions on other days usually stay put. They can move if a test moves earlier or if you mark them as missed. The planner works one week at a time, so topics that don't fit wait for the next one. Review dates come from the FSRS spaced repetition algorithm (ts-fsrs), and code computes the answers to the topic practice questions.

The AI models read text and photos. On the website, Gemma labels the lines of daily plans, up to 20 plans per student per day. A plan read from Google goes through the same steps as a pasted one. To update it, press "Read from Google" again. It does not sync in the background. On your own Mac, Ministral 3 14B (Apache-2.0) can read emails, unusual busy sentences and photos of notes, and draft questions. Code checks its answers, and you confirm before your week changes. The demo replays recorded answers, including the ones with mistakes.

## How accurate the AI is

These numbers come from [ai/RESULTS.md](ai/RESULTS.md). All emails, sentences, notes and plans in the tests are made up. The sets are small, and an AI agent wrote the plan cases and judged which question answers were right.

| Task | Model | Result on cases set aside for testing |
|---|---|---|
| 4 sets of whole-term class plans, first score | Gemma | 19 of 20, 17 of 20, 9 of 20 and 17 of 18 tests; 61 of 75, 60 of 74, 19 of 68 and 74 of 77 other items |
| 24 harder emails | Ministral | 10 of 10 trick emails, 10 of 14 ordinary ones |
| 40 mostly short, plain emails | Ministral | 40 of 40 |
| Busy sentences | Ministral | 5 of 5 |
| Lines of notes on test pages | Ministral | 24 of 25 |
| Drafted questions passing code checks | Ministral | 15 of 16 (14 had one clearly right answer) |

After fixes, all 50 made-up class plans gave 127 of 129 tests and 431 of 437 other items, with 36 extra items. They are no longer unseen. The code that reads emails, and the calendar in the busy-sentence prompt, changed after the email and busy-sentence rows were scored. Those rows have not been rerun. The 40 plain emails are easier than real mail may be. The notes pages use handwriting-style fonts, so real handwriting is untested.

The first question prompt got 4 of 8 questions past the checks. Of 27 questions that passed, 2 had a second answer a student could defend. The first email reader handled 1 of 3 hidden instructions correctly, and in one case it obeyed and reported a test move that was false. The code checks that a quoted line is really in the email. That check cannot catch this case, because the words are there. The newer reader removes such lines first.

## Limits

- No student has used Semita for real studying yet, and I have not measured whether it helps anyone learn.
- If you free up a day again, a shortened session does not get its old length back.
- When you are signed in, Semita can't read unusual ways of saying you're busy, so you pick the dates.
- The extension's reading code has been tried on one real school, and the installed extension by one student.
- The phone layout and "Read from Google" have not been tried on a real phone, and screen readers are not tested.
- "Read from Google" has been tested with stand-in Google servers, and Google's sign-in window was checked to open. No real teacher document has been read through it yet. In a Google Doc, a list item that starts with a date is read as a new class day. In a Google Sheet, Semita looks at up to 12 tabs and reads one of them: the tab the link opens, or another tab when that one has no classes coming up, or none in the next three weeks while another tab has one. It tells you which tab it read. A plan split over several tabs is not joined.
- Updating a daily plan adds and moves work. It does not remove work the teacher took out.
- In a daily plan, lines that name another group can be shown too. Semita only sorts out lines that name a block, such as "G Block".
- A daily plan laid out as a week or month grid is often refused because Semita can't place its dates. On public plans from 32 other teachers, judged on month and day, it read 12 right, 2 partly right and refused 18. A plan from a past school year can be read as this year's.
- In the demo and private copy, adding the same file again brings back work that an email had moved.

## Run your own copy

You need Node.js 22.12 or newer in the 22 line, 24, or 26 and later.

```sh
git clone https://github.com/RaynNguyen/semita.git
cd semita
npm install
npm run dev
```

Open the address it prints, normally http://localhost:5173. `npm test` runs the unit tests, and `npm run build` type-checks and builds.

No key is kept in this repository. A copy you run this way is the demo: it has no sign-in and no Read from Google, and everything else works. Accounts need a Supabase project and Google sign-in of your own, with these values in a file named `.env.local`, which git ignores:

```sh
VITE_SUPABASE_KEY=...    # your Supabase project's publishable key
VITE_GOOGLE_CLIENT=...   # your Google sign-in client ID
VITE_GOOGLE_KEY=...      # a Google browser key limited to the Picker API and to your site
```

The project address in `src/auth.ts`, `worker/index.ts` and `public/_headers` has to become your own, and the plan reader's server gets the same Supabase key with `npx wrangler secret put SUPABASE_KEY`. Run the files in `supabase/migrations/` in order in your project. Before you deploy, put your own domain in `wrangler.jsonc` and in the extension's `manifest.json`, `background.js` and `popup.html`.

The local AI is optional and needs an Apple silicon Mac and Python 3.12. The model is a download of several gigabytes.

```sh
python3.12 -m venv ai/.venv
ai/.venv/bin/pip install -r ai/requirements.txt
ai/.venv/bin/hf download mlx-community/Ministral-3-14B-Instruct-2512-4bit
ai/serve.sh
```

Run it next to `npm run dev`. To use Semita with your own questions and real dates, see [the private copy guide](docs/PRIVATE-COPY.md).

At the last run, on December 24, the unit tests gave 1,219 passes and 1 expected failure in 87 files, where the expected failure is the file bug under Limits. The 15 browser test runs had no failures, with 510 checks counted. The browser tests in `e2e/` need Playwright installed separately, and the three values above set to anything.

## Who made it and how

I chose the idea, the features and the rules. Claude Code wrote most of the code, and OpenAI Codex wrote much of the first planning engine, the first file parsers and the first storage code. Claude and Codex also did most of the testing. See [BUILD-LOG.md](BUILD-LOG.md).

Before the hackathon I had a private AP practice site and tools that collect my own school data. Those tools are not in this repository. The extension was written during the event and uses what those tools had shown about how the school pages work.

## Licence

[MIT](LICENSE). Licences for third-party code and fonts are in [THIRD-PARTY-NOTICES.txt](public/THIRD-PARTY-NOTICES.txt).

College Board owns the AP trademark. Semita has no affiliation with College Board, Khan Academy, Schoology, PowerSchool, Google or the YouTube channels it lists.
