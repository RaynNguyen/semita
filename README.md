# <img src="public/favicon.svg" width="36" alt=""> Semita

Semita is a free study planner for high school students. When you lose a day, type "I'm busy the next 2 days". It moves the study sessions that have to move, keeps every one on your list, and says why each landed where it did.

**[Open Semita](https://semita.ryanguyen.com)**. The demo needs no account, and nothing has to be installed.

![The Plan screen after a squeeze: Monday and Tuesday are busy, four sessions have moved, and all 11 are kept](docs/screenshots/squeeze.png)

*Semita* is Latin for "path". The logo is an open book with a path running down the middle, and the path bends into an S. The book is what you have to study, and the path is the plan that takes you through it, even when the week changes.

## Start using it

1. Open [semita.ryanguyen.com](https://semita.ryanguyen.com) and sign in with Google. You get an empty week with today's date, saved online so it opens on your other devices.
2. Add your courses in Courses & accounts. You can type them in, or import a Schoology calendar (`.ics`) or a CSV of assignments.
3. Paste a teacher's daily plan. Semita finds the homework and tests in it, and you pick what to keep.
4. When something comes up, press "I'm busy…" and say when.

There is also a Chrome extension that brings your courses, grades, teachers and due dates from Schoology and PowerSchool while you are signed in there. PowerSchool's terms do not allow automated reading without permission, so ask your school first. The steps and limits are in [extension/README.md](extension/README.md).

## Try it in two minutes

The demo follows Linh, a made-up student whose clock is fixed at Monday, January 11, 2027, 4:00 PM.

1. On **Today**, press **I'm busy…**. The sentence "I'm busy the next 2 days" is already typed.
2. Press **Squeeze my week**. Four sessions move, one gets five minutes shorter, and all 11 stay.
3. Click a session with an amber dot to read "Why here?".
4. Open **Practice**, start the planned review and pick a wrong answer to see which mistake it stands for.
5. Open **Inbox** and press **Read this email** to see a test date found in an email.

The emails, grades and school files are made up too. In the demo, the emails, notes and class plan replay answers recorded from the real AI models.

## What you can do

| Paste a teacher's plan | Plan a whole unit |
|---|---|
| ![Six pieces of homework and tests found in a chemistry plan, each with a tick box](docs/screenshots/daily-plan.png) | ![AP Chemistry Unit 6 with five topics planned this week](docs/screenshots/unit.png) |
| **See which mistake you made** | **See where a date came from** |
| ![A wrong answer marked "Forgot to divide", with a number line](docs/screenshots/practice.png) | ![An email with the sentence about the new test date highlighted](docs/screenshots/inbox.png) |

| Screen | What it does |
|---|---|
| Today | Shows what is next, how close the test is, and late work in order of importance. |
| Plan | A week you can add to, drag, resize, squeeze and undo. |
| Homework | Lists everything due, with late work at the top. Tick it off, or plan up to 45 minutes for it in one click. |
| Daily plans | Finds the homework and tests in a teacher's plan. You choose what goes into Homework. Needs an account. |
| Classes | Covers AP Chemistry, Statistics, Microeconomics and Macroeconomics: 26 units and 224 official topics, each with at least one video. Preview a video for five seconds, or open a unit as a YouTube playlist. Tick what you have finished, and one click plans the rest of a unit in order. |
| Practice | Has questions with new numbers each time for 44 calculation topics, plus a planned review of eight AP Statistics questions on standard error. Each wrong choice in the review stands for a known mistake, such as dividing by n when the formula needs √n. |
| Inbox | Finds tests and deadlines in an email and highlights the sentence it used. The website shows this on sample emails. Reading your own needs the [local AI](#run-your-own-copy). |
| Notes | Copies a photo of your notes into text you can correct, then drafts questions marked "may be wrong". This also needs the local AI. |
| Settings | Switches between light and dark, backs up and restores your week, and deletes your account. |

If two devices disagree about your week, you choose which one to keep, and Semita downloads the other first.

## Your data

Without an account, your week, answers and settings stay in your browser. With one, they are also saved in a Supabase database in Singapore. Other students cannot open them, but I own the database and could technically see them. You can delete your account and saved week in Settings.

When you paste a daily plan, about four weeks of its lines go to an AI model at Cloudflare, without links, email addresses or names written like "Ms. Lee". Cloudflare [says](https://developers.cloudflare.com/workers-ai/platform/data-usage/) it does not keep the text or train on it.

Nothing loads from YouTube until you open a topic's previews or press play. YouTube then sees that visit like any other.

## How it works

Plain code does the planning and marking. AI only reads: Gemma 4 26B finds the work in class plans on the website, and Ministral 3 14B handles emails, notes and unusual busy messages on your own computer. You confirm before anything the AI read changes your week.

```mermaid
flowchart TD
  plan["Teacher's daily plan"] --> gemma["Gemma 4 26B<br/>on Cloudflare"]
  gemma --> dates["Code works out<br/>the dates"] --> confirm
  busy["Busy sentence"] --> rule{"Simple phrase?"}
  rule -->|yes| planner["Planner<br/>plain code"]
  rule -->|no| ai["Ministral 3 14B<br/>on your Mac"]
  email["Email or notes photo"] --> ai
  ai --> checks["Code checks dates<br/>and quotes"]
  checks -->|"dates and deadlines"| planner
  checks -->|"questions"| self["Self-check in Notes"]
  files[".ics and .csv files"] --> confirm
  planner -->|"new week and reasons"| confirm{"You confirm"}
  confirm --> store[("Saved in this browser,<br/>and online if signed in")]
  practice["Practice answers"] --> learning["Mastery score<br/>and review date"] --> store
```

In a squeeze, sessions on free days stay put. Deadline work moves first, then reviews by weakest skill, then the rest onto the lightest day. A day above 100 minutes gets a warning, and a session that cannot fit stays on the list with one. All the rules, with worked examples, are in [ENGINE-NOTES.md](ENGINE-NOTES.md).

| Job | Who does it |
|---|---|
| Simple busy phrases: "the next 2 days", "tomorrow 4 to 6" | Code: `src/busy.ts` |
| Other sentences about busy days or a moved test | AI reads, code checks the dates |
| Finding work in a teacher's daily plan | Code cuts the plan to four weeks of numbered lines, AI names the lines with work, code works out the dates and looks again for tests |
| Finding work in an email | AI reads, code drops any item whose quote is not in the email |
| Copying notes and drafting questions | AI drafts, code drops questions without a quote or four different answers |
| Moving sessions and writing "Why here?" | Code: `src/engine/planner.ts` |
| Practice questions, answers and mistakes | Code: `src/engine/questions.ts`, `src/drills.ts` |
| Mastery score and late-work order | Code: `src/engine/learning.ts` |
| Review dates | [FSRS](https://github.com/open-spaced-repetition/ts-fsrs), through the `ts-fsrs` library |

## How accurate is the AI?

These scores are on made-up cases the model had not been tuned on:

| Test | Result |
|---|---|
| Messy class plans: tests found | 6 of 6 |
| Messy class plans: other work found | 16 of 16, plus 4 extra lines |
| Short, plain emails, every item right | 40 of 40 |
| Harder ordinary emails, every item right | 10 of 14 |
| Emails with a hidden trick for the AI, every item right | 10 of 10 |
| Sentences about busy days | 5 of 5 |
| Lines of notes copied exactly | 14 of 14 |
| Drafted questions that passed the code checks | 15 of 16 |

The first email reader got only 2 of those 10 trick emails right. Now the AI first marks lines written to a machine, code removes them, and only the rest is searched for schoolwork. The 40 plain emails were scored last, after a fix that makes the AI look again when it misses a plain deadline. The questions first scored 4 of 8, and the result above came after a fix, on new pages.

The reader still misses or mislabels some ordinary schoolwork, and a new kind of trick could get through. Across all runs, 2 of the 27 questions that passed the checks had a second answer you could defend. The set is small, the notes used handwriting-style fonts, and the AI agent that built the question drafting also judged the questions. All results, including the bad ones, are in [ai/RESULTS.md](ai/RESULTS.md).

## Limits

- No student has used Semita for real studying yet, and I have not measured whether it helps anyone learn. The mastery score is a simple formula.
- It plans one week at a time. Topics that do not fit wait for next week. The demo has one fixed week, so you cannot see that there.
- Only 44 of the 224 topics have practice questions, and each of those repeats one kind with new numbers. The planned review covers one AP Statistics skill.
- When a test moves earlier, sessions can get shorter to fit. One shortened by a squeeze does not grow back when you free the day.
- A later topic on a free day stays there, even when an earlier one has to move behind it.
- Semita cannot open a teacher's document by itself, and it notices a changed plan only when you paste it again. If Schoology later lists the same work under a different name, you see it twice. The three messy plans it was scored on are made up.
- All students share a small free AI allowance, and each can have 20 plans read a day.
- The extension has been used at one real school, mine, on one login. Other schools' pages may differ.
- The phone layout was tested in phone-sized browser windows and has not been tried on a real phone. Screen readers are not tested; an automatic axe-core check of 11 screens found no unnamed buttons or contrast problems.
- Semita does not read Gmail. On the website, the AI reads class plans only.

## Run your own copy

The website needs none of this. To run the code yourself, you need Node.js 22.12 or newer in the 22 line, 24, or 26 and later.

```sh
git clone https://github.com/RaynNguyen/semita.git
cd semita
npm install
npm run dev
```

Open the address it prints, normally `http://localhost:5173`.

To read your own emails and notes, add the local AI. It needs an Apple silicon Mac, Python 3.12 and a download of several gigabytes. The model server listens only on your Mac and refuses other websites. Emails and photos go only to that model. Steps are in [ai/README.md](ai/README.md). You can also set up a [private copy](docs/PRIVATE-COPY.md) with your own questions and calendar.

`npm test` runs 597 unit tests in 76 files. Some try random weeks, saves, school pages, calendars and damaged files, new ones on every run, and one works out every practice answer a second way. One test is marked as a known fault: adding the same file again brings back work an email had moved (private copy only).

The browser tests in `e2e/` walk through whole visits in Chrome and Safari's engine: the demo, a new student, a week of homework, a phone, two devices, a shared computer, backups, a bad connection, and the extension on made-up school sites. `node e2e/mutants.mjs` breaks the code in 168 places, one at a time, to check that a test notices each, and `e2e/mutants-browser.mjs` does the same to the extension. No test contacts a real service. `npm run build` checks the types and builds the app.

## Who made it

I'm Ryan, a Grade 11 student, and I made Semita for ForgeHacks December 2026 (AI + Education track). The event opened on December 21, 2026 at 00:00 Vietnam time, and the first commit here is from December 22, 03:18.

I chose the idea, features, look and rules, and rejected versions I did not like. Claude Code wrote most of the code. OpenAI Codex wrote much of the first planning engine, the first file parsers and the first storage code, and did some of the research. Claude and Codex did most of the testing. [BUILD-LOG.md](BUILD-LOG.md) marks who wrote each commit.

Before the event I had tools that collect my own Schoology and PowerSchool data, and a private AP practice site. My private copy uses the tools, and they are not in this repo. The extension was written during the event, using what those tools had taught me about the pages.

Semita is built with React, TypeScript, Vite, Tailwind CSS, Supabase, Cloudflare Workers AI, ts-fsrs, ical.js, csv-parse, the Temporal polyfill, Lucide icons, Geist, Vitest, mlx-vlm, Gemma 4 26B and Ministral 3 14B (Apache 2.0). Design rules are in [DESIGN.md](DESIGN.md).

*Semita* is Latin for "a path". AP is a trademark of College Board. Semita is not affiliated with College Board, Khan Academy, Schoology, PowerSchool, Google or the YouTube channels it lists.

## Licence

[MIT](LICENSE). Third-party licences are in [public/THIRD-PARTY-NOTICES.txt](public/THIRD-PARTY-NOTICES.txt).
