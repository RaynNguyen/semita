# Semita

Semita is a free study planner for high school students: type "I'm busy the next 2 days" and it moves the study sessions that have to move, keeps every one on your list, and says why each landed where it did.

![The Plan screen after a squeeze: Monday and Tuesday are busy, four sessions have moved, and all 11 are kept](docs/screenshots/squeeze.png)

*Semita* is Latin for "a path". I made it for ForgeHacks December 2026, in the AI + Education track. How it was made, request by request, is in [BUILD-LOG.md](BUILD-LOG.md).

## Try it

**[semita.ryanguyen.com](https://semita.ryanguyen.com)**

1. On **Today**, press **I'm busy…**. The sentence "I'm busy the next 2 days" is already typed.
2. Press **Squeeze my week**. Four sessions move, one gets five minutes shorter, and all 11 stay.
3. Click a session with an amber dot to read "Why here?".
4. Open **Practice** and pick a wrong answer to see which mistake it stands for.
5. Open **Inbox** and press **Read this email**. The website replays an answer recorded from the real AI model.

**This is a demo with made-up data.** Linh, the emails, the grades and the school files are fictional. The clock is fixed at Monday, January 11, 2027, 4:00 PM. The demo connects to no accounts. The AI model runs only on a Mac you set it up on. The website shows recorded answers from that same model for the four sample emails and one sample page of notes, and says so. It sends nothing you type or upload to any server. For your own email, you add the change by hand.

## Where AI is used, and where plain code decides

I wanted to rely on AI as little as possible. One open model, Ministral 3 14B (Apache 2.0), does the reading. It never schedules a session, sets your mastery or changes your week by itself.

| Job | Who does it |
|---|---|
| "I'm busy the next 2 days", "today", "tomorrow", or part of one day: "busy tomorrow 4 to 6" | Code (`src/busy.ts`) |
| Other sentences about busy days or a moved test | AI reads it, code checks the dates, you confirm |
| Finding work in an email | AI. Code drops any item whose quote is not in the email, and you confirm each change |
| Copying a photo of notes | AI, and you can correct the text |
| Drafting questions from notes | AI. Code drops questions without a quote from your notes or without four different answers. They do not change your mastery score. On a topic page, your answers mark the topic as started or known |
| Moving sessions and writing "Why here?" | Code (`src/engine/planner.ts`) |
| Practice questions, answers and mistakes | Code (`src/engine/questions.ts`, and `src/drills.ts` for topic pages) |
| Mastery score and late-work order | Code (`src/engine/learning.ts`) |
| Review dates | [FSRS](https://github.com/open-spaced-repetition/ts-fsrs), through the `ts-fsrs` library |

In a squeeze, sessions on free days stay put. For the ones that must move, deadline work goes first, then reviews by weakest skill, then the rest on the lightest day. Topics of one class that move stay in teaching order. A day above 100 minutes gets a warning. A session that cannot fit stays on the list with a warning.

## What it does

- **Today:** what is next, how close the test is, and late work in order of importance.
- **Plan:** a week you can add to, drag, resize and squeeze. Each moved session has a "Why here?" note, and a squeeze can be undone. **Due dates** lists every deadline, and one click plans up to 45 minutes for it at the best free time.
- **Practice:** eight AP Statistics questions on standard error. Each wrong choice stands for a known mistake, such as dividing by n when the formula needs √n. Finishing a review shows your score and puts the next review in the plan.
- **Inbox:** finds tests and deadlines in an email you paste, or in the samples, and highlights the sentence it used.
- **Notes:** copies a photo of your notes into text you can correct, then drafts questions from it, marked "may be wrong".
- **Classes:** AP Chemistry, Statistics, Microeconomics and Macroeconomics, unit by unit and topic by topic: 26 units and 224 official topics, each with at least one video that names it. Open a topic to watch. 44 calculation topics also have practice questions with new numbers each time, worked out by code, so they need no AI. A wrong answer sends you back to the video and brings the topic back for review. **Plan this unit** puts its topics into free time in order and says how many fit. The rest wait for next week. You can also set where your class is, and make a test from a range of topics to see what is still weak. The other AP classes list YouTube channels from `src/channels.ts`.
- **Courses & accounts:** type in your courses and bring in a Schoology calendar file (`.ics`) or a CSV of assignments.
- **Setup and Settings:** import files, back up, restore and delete. Setup offers a start sentence on Today. Evidence for start sentences is mixed for high schoolers, so it is off until you turn it on. You can also have mistakes explained by diagram or text. Semita never labels you as a type of learner.

## Architecture

Semita is a React and TypeScript app with no database. The dashed part exists only in a private copy.

```mermaid
flowchart TD
  busy["Typed sentence about busy days"] --> rule{"Simple phrase?<br/>src/busy.ts"}
  rule -->|yes| engine["Planner, plain code<br/>src/engine/planner.ts"]
  rule -->|no| ai["Ministral 3 14B on this Mac<br/>ai/serve.py"]
  email["Email text"] --> ai
  photo["Photo of notes"] --> ai
  ai -->|"dates, or work with a quote"| checks["Code checks the answer<br/>src/ai/client.ts"]
  ai -->|"copied notes"| text["Text you can correct"]
  text -->|"draft questions"| ai
  ai -->|"questions with quotes"| checks
  checks -->|"questions that pass"| self["Self-check in Notes<br/>not saved"]
  checks -->|"busy days or a moved test"| engine
  checks -->|"work from an email"| change["Works out the change<br/>src/applyEmail.ts"]
  change -->|"planned sessions must move"| engine
  change --> confirm{"You confirm"}
  engine -->|"new week and reasons"| confirm
  confirm --> store[("Saved in this browser<br/>src/state.ts, src/store")]
  files[".ics and .csv files"] --> imports["Import and merge<br/>src/imports.ts"] --> confirm
  edits["Drag, resize, add, delete"] --> rules["Overlap and hours check<br/>src/engine/edits.ts"] --> store
  questions["Practice question from code<br/>src/engine/questions.ts"] --> learning["Mastery and FSRS date<br/>src/engine/learning.ts"]
  learning --> store
  learning -->|"review finished"| next["Next review placed<br/>src/engine/planner.ts"] --> store
  store --> screens["Today, Plan, Practice"]
  accounts["Private copy: Google Calendar link<br/>and your own school tools"] -.-> connect["server/connect.ts"] -.-> sync["src/sync.ts"] -.-> store
```

## Run it

You need Node.js 22.12 or newer in the 22 line, 24, or 26 and later.

```sh
git clone https://github.com/RaynNguyen/semita.git
cd semita
npm install
npm run dev
```

Open the address it prints, normally `http://localhost:5173`. It works on a computer, a tablet or a phone.

## Test it

```sh
npm test
npm run build
```

The first runs the unit tests: 177 in 26 files. One works out every practice answer a second way. Two of them try random weeks and damaged files, new ones on every run. The second checks the types and builds the app into `dist/`. Engine rules and worked examples are in [ENGINE-NOTES.md](ENGINE-NOTES.md), and design rules are in [DESIGN.md](DESIGN.md).

## Run the optional local AI

This needs an Apple silicon Mac, Python 3.12 and a download of several gigabytes. Without it you can still plan, practice and add deadlines by hand. From the repo root:

```sh
python3.12 -m venv ai/.venv
ai/.venv/bin/pip install -r ai/requirements.txt
ai/.venv/bin/hf download mlx-community/Ministral-3-14B-Instruct-2512-4bit
ai/serve.sh
```

Leave it running and start `npm run dev` in a second terminal. The model server listens only on this Mac, runs offline and refuses pages from other websites. Stop it with Ctrl+C. More detail is in [ai/README.md](ai/README.md).

## Use it for your own classes

`npm run me`, or double-clicking `Semita.command` on a Mac, opens a second Semita at `http://localhost:5192` with today's real date and your own questions. Its data is separate from the demo's.

It needs `private/me.json`. Git ignores the `private` folder and no build includes it:

```json
{
  "exam": "2027-05-11",
  "noSchool": [["2027-01-15", "2027-01-18"]],
  "skills": ["Probability"],
  "items": [{
    "id": "p1", "skill": "Probability",
    "stem": "<p>Question</p>", "choices": ["A", "B", "C", "D"], "answer": "B",
    "explain": "<p>Why</p>", "source": "Unit 3 test, Q1", "note": ""
  }]
}
```

Every skill needs at least one question. `answer` is the letter of the right choice. `stem`, `choices` and `explain` are shown as HTML, so only use questions you trust. The exam is an AP Statistics exam for now. Each Monday, unfinished work gets a new time and reviews that are due join the week.

**Courses & accounts** connects more in your own copy:

- **Google Calendar** uses your calendar's private link. Semita plans around events and cannot change them. The link is kept in `~/.config/semita/connections.json`, outside this project, and is sent only to Google.
- **Schoology and PowerSchool** use tools you already have. Semita includes no scraper. `private/tools.json` names the command to run, its folder and the Markdown file it writes:

```json
{
  "schoology": { "run": ["python3", "schoology.py"], "cwd": "/path/to/tools", "file": "/path/to/schoology.md" },
  "powerschool": { "run": ["python3", "powerschool.py"], "cwd": "/path/to/tools", "file": "/path/to/grades.md" }
}
```

Opening Semita reads the file, and **Update** runs the command first. `src/connect/tools.ts` shows the format it reads. Semita keeps due dates, courses and grades, and leaves out teacher names.

## How accurate is the AI?

The model was tested on made-up emails, sentences and notes. The first cases and their expected answers were committed before any scored run. Half were used to tune the prompts. The other half was run once:

| Test on unseen cases | Result |
|---|---|
| Emails with every item exactly right | 10 of 12 |
| Sentences about busy days | 5 of 5 |
| Lines of notes copied exactly | 14 of 14 |
| Drafted questions that passed the code checks | 4 of 8 |

After that run the question prompt was fixed and tested once on four new pages, where 15 of 16 questions passed the checks.

**Tricks hidden in emails.** In that first test, only 1 of 3 emails with hidden instructions for the AI came out right, and in one the model obeyed them. The reader now works in two steps: the AI marks lines written to a machine, code removes them, and only the rest is searched for schoolwork. Both readers were then scored on 24 new emails, written by a separate AI agent and not looked at before the new reader was frozen:

| Every item exactly right | Before | Now |
|---|---|---|
| Emails with a hidden trick | 2 of 10 | 10 of 10 |
| Ordinary emails | 9 of 14 | 10 of 14 |

A new kind of trick can still get through, so you see the quote and confirm every change.

**What else goes wrong:** the reader still misses or mislabels some ordinary schoolwork. Two of the 27 questions that passed the checks across all runs had a second answer you could defend.

The set is small. The notes used handwriting-style fonts, so real handwriting may do worse, and the AI agent that built this part judged the questions. All results are in [ai/RESULTS.md](ai/RESULTS.md).

## Limits

- Semita shows and plans one week at a time. Topics that do not fit wait and are planned when the next week starts. The demo has one fixed week, so you cannot see that there, and one practice skill.
- The Practice tab covers only AP Statistics. Topic pages have practice questions for 44 calculation topics out of 224, and each topic repeats one kind of question with new numbers.
- Below 1000 pixels wide, Semita uses its phone layout. It was tested in phone and tablet-sized browser windows, not on a real phone.
- File import reads times in Vietnam's time zone.
- When a test moves earlier, sessions can get shorter to fit. In the sample email, the practice test drops from 90 to 40 minutes.
- The AI misses some plain deadlines, mostly in one-line messages. You can always add one by hand.
- A session shortened by a squeeze does not grow back when you free the day.
- A later topic on a free day stays there, even when an earlier one has to move behind it.
- The mastery percentage comes from a simple formula that has not been tested with students.
- No student has used Semita for real studying yet, and I have not measured whether it helps anyone learn.
- Not built: Gmail reading, accounts, sync between devices and a hosted AI.
- Not tested: screen readers. An automatic check with axe-core found no unnamed buttons and no contrast problems on 11 screens, in light and dark.

**Privacy:** your week, answers and settings stay in this browser's storage. Emails, messages and photos go only to the model on your own computer. On the website they go nowhere. A video loads from YouTube (youtube-nocookie.com) only when you press play, and YouTube then sees that visit like any other.

## Prior work and AI assistance

**Made during the event:** the first commit in this repo is from December 22, 2026, 03:18 Vietnam time. The event opened on December 21 at 00:00.

**Made before the event:** I already had tools that collect my own Schoology and PowerSchool data. My private copy of Semita uses them, and they are not in this repo. I also had a private AP practice site.

**Who did what:** I built Semita with Claude Code. I chose the idea, features, look and rules, and rejected versions I did not like. Most of the testing was done by Claude and Codex. Claude wrote most of the code. OpenAI Codex wrote much of the first planning engine, the first file parsers and the first storage code, and did some of the research. [BUILD-LOG.md](BUILD-LOG.md) marks who wrote each commit.

**Libraries and model:** React, Vite, Tailwind CSS, ts-fsrs, ical.js, csv-parse, the Temporal polyfill, Lucide icons, the Newsreader and Geist fonts, Vitest, mlx-vlm and Ministral 3 14B.

AP is a trademark of College Board. Semita is not affiliated with College Board, Khan Academy, Schoology, PowerSchool, Google or the YouTube channels it lists.

## Licence

[MIT](LICENSE). Third-party licences are in [public/THIRD-PARTY-NOTICES.txt](public/THIRD-PARTY-NOTICES.txt).
