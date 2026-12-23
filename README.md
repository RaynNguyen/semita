# Semita

**A free study planner for high school students.** Type "I'm busy the next 2 days" and Semita moves the study sessions that have to move, keeps every one on your list, and says why each landed where it did.

**[Try the demo](https://semita.ryanguyen.com)** · [Build log](BUILD-LOG.md) · [AI test results](ai/RESULTS.md) · Made for ForgeHacks December 2026, AI + Education track

![The Plan screen after a squeeze: Monday and Tuesday are busy, four sessions have moved, and all 11 are kept](docs/screenshots/squeeze.png)

## Try it in two minutes

1. On **Today**, press **I'm busy…**. The sentence "I'm busy the next 2 days" is already typed.
2. Press **Squeeze my week**. Four sessions move, one gets five minutes shorter, and all 11 stay.
3. Click a session with an amber dot to read "Why here?".
4. Open **Practice**, start the planned review and pick a wrong answer to see which mistake it stands for.
5. Open **Inbox** and press **Read this email** to see a test date found in an email.

Everything in the demo is made up: Linh, the emails, the grades and the school files. Its clock is fixed at Monday, January 11, 2027, 4:00 PM. Until you sign in, nothing you type or upload is sent to a server, so the sample emails, notes and class plan replay answers recorded from the real models. Signed in, you can paste your own teachers' daily plans.

## What it does

| Practice names the mistake | Inbox shows its source | Classes plans a unit |
|---|---|---|
| ![A wrong answer marked "Forgot to divide", with a number line](docs/screenshots/practice.png) | ![An email with the sentence about the new test date highlighted](docs/screenshots/inbox.png) | ![AP Chemistry Unit 6 with five topics planned this week](docs/screenshots/unit.png) |

- **Today:** what is next, how close the test is, and late work in order of importance.
- **Plan:** a week you can add to, drag, resize, squeeze and undo.
- **Homework:** everything due, with late work at the top. Tick it off, or plan up to 45 minutes for it in one click.
- **Practice:** choose a course and a topic, or start the planned review: eight AP Statistics questions on standard error. Each wrong choice stands for a known mistake, such as dividing by n when the formula needs √n. Finishing a review plans the next one.
- **Classes:** AP Chemistry, Statistics, Microeconomics and Macroeconomics, with 26 units and 224 official topics. Every topic has at least one video, and 44 calculation topics have questions with new numbers each time. Preview a video for five seconds, watch it in a pop-up, or open a unit as a YouTube playlist. Tick the units and topics you have finished, and one click plans the rest of a unit in order.
- **Inbox:** finds tests and deadlines in an email and highlights the sentence it used.
- **Notes:** copies a photo of your notes into text you can correct, then drafts questions marked "may be wrong".
- **Courses & accounts** and **Settings:** add courses, import a Schoology calendar (`.ics`) or a CSV of assignments, back up, restore and delete. Switch between light and dark at any time.
- **Browser extension (optional, with an account):** brings your own courses, grades, teachers and due dates from Schoology and PowerSchool while you are signed in there, and your phone shows them too. Download it in Courses & accounts. Steps, terms and limits are in [extension/README.md](extension/README.md).
- **Accounts (optional):** sign in with Google to start your own empty week, with real dates. It saves online and opens on your other devices. If two devices disagree, you choose which week to keep, and the other is downloaded first. You can delete your account and saved week in Settings.

## How it works

Semita is a React and TypeScript app. The demo has no database. Signed-in weeks are saved in Supabase, where each student can reach only their own row. I wanted to rely on AI as little as possible, so open models only read text and photos and draft questions from notes: Gemma 4 26B reads class plans on the website, and Ministral 3 14B does the rest on your own computer. Plain code does the planning and marking, and you confirm before anything the AI read changes your week.

```mermaid
flowchart TD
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

| Job | Who does it |
|---|---|
| Simple busy phrases: "the next 2 days", "tomorrow 4 to 6" | Code: `src/busy.ts` |
| Other sentences about busy days or a moved test | AI reads, code checks the dates |
| Finding work in an email | AI reads, code drops any item whose quote is not in the email |
| Finding work in a teacher's daily plan | Code cuts the plan to four weeks of numbered lines, AI names the lines with work, code works out the dates and looks again for tests |
| Copying notes and drafting questions | AI drafts, code drops questions without a quote or four different answers |
| Moving sessions and writing "Why here?" | Code: `src/engine/planner.ts` |
| Practice questions, answers and mistakes | Code: `src/engine/questions.ts`, `src/drills.ts` |
| Mastery score and late-work order | Code: `src/engine/learning.ts` |
| Review dates | [FSRS](https://github.com/open-spaced-repetition/ts-fsrs), through the `ts-fsrs` library |

**How a squeeze decides.** Sessions on free days stay put. Of the ones that must move, deadline work goes first, then reviews by weakest skill, then the rest on the lightest day. A day above 100 minutes gets a warning, and a session that cannot fit stays on the list with a warning. All rules and worked examples are in [ENGINE-NOTES.md](ENGINE-NOTES.md).

## Run it

You need Node.js 22.12 or newer in the 22 line, 24, or 26 and later.

```sh
git clone https://github.com/RaynNguyen/semita.git
cd semita
npm install
npm run dev
```

Open the address it prints, normally `http://localhost:5173`.

**Test it:** `npm test` runs 597 unit tests in 76 files. Some try random weeks, saves, school pages, calendars and damaged files, new ones on every run, and one works out every practice answer a second way. One test is marked as a known fault: adding the same file again brings back work an email had moved (private copy only). The browser tests in `e2e/` walk through whole visits in Chrome and Safari's engine: the demo, a new student, a week of homework, a phone, two devices, a shared computer, backups, a bad connection, and the extension on made-up school sites. `node e2e/mutants.mjs` breaks the code in 168 places, one at a time, to check that a test notices each, and `e2e/mutants-browser.mjs` does the same to the extension. No test contacts a real service. `npm run build` checks the types and builds the app.

**Add the AI (optional):** this needs an Apple silicon Mac, Python 3.12 and a download of several gigabytes. The model server listens only on your Mac and refuses other websites. Steps are in [ai/README.md](ai/README.md).

**Use your own classes (optional):** a separate private copy runs on today's date with your own questions and calendar. Steps are in [docs/PRIVATE-COPY.md](docs/PRIVATE-COPY.md).

## How accurate is the AI?

These scores are on made-up cases the model had not been tuned on:

| Test | Result |
|---|---|
| Short, plain emails, every item right | 40 of 40 |
| Harder ordinary emails, every item right | 10 of 14 |
| Emails with a hidden trick for the AI, every item right | 10 of 10 |
| Messy class plans (Gemma 4 26B): tests found | 6 of 6 |
| Messy class plans: other work found | 16 of 16, plus 4 extra lines |
| Sentences about busy days | 5 of 5 |
| Lines of notes copied exactly | 14 of 14 |
| Drafted questions that passed the code checks | 15 of 16 |

The first email reader got only 2 of those 10 trick emails right. Now the AI first marks lines written to a machine, code removes them, and only the rest is searched for schoolwork. The 40 plain emails were scored last, after a fix that makes the AI look again when it misses a plain deadline. The questions first scored 4 of 8, and the result above came after a fix, on new pages.

It still makes mistakes. The reader misses or mislabels some ordinary schoolwork, a new kind of trick could get through, and 2 of the 27 questions that passed the checks across all runs had a second answer you could defend. The set is small, the notes used handwriting-style fonts, and the AI agent that built this part judged the questions. All results, including the bad ones, are in [ai/RESULTS.md](ai/RESULTS.md).

## Limits

- **Not tested with students.** No student has used Semita for real studying yet, and I have not measured whether it helps anyone learn. The mastery score is a simple formula.
- **One week at a time.** Topics that do not fit wait for next week. The demo has one fixed week, so you cannot see that there.
- **Practice is narrow.** Only 44 of the 224 topics have questions, and each of those repeats one kind with new numbers. The planned review covers one AP Statistics skill.
- **Sessions can shrink.** When a test moves earlier, sessions can get shorter to fit, and one shortened by a squeeze does not grow back when you free the day.
- **Order can slip.** A later topic on a free day stays there, even when an earlier one has to move behind it.
- **Devices.** The phone layout was tested in phone-sized browser windows, not on a real phone. Screen readers are not tested; an automatic axe-core check of 11 screens found no unnamed buttons or contrast problems.
- **The extension is new.** It has been used at one real school, mine, on one login. Other schools' pages may differ. PowerSchool's terms do not allow automated reading without permission, so ask your school first.
- **Daily plans are pasted.** Semita cannot open a teacher's document by itself, and it notices a changed plan only when you paste it again. If Schoology later lists the same work under a different name, you see it twice. The three messy plans it was scored on are made up. All students share a small free AI allowance, and each can read 20 plans a day.
- **Not built:** Gmail reading. On the website, the AI reads class plans only. Emails, notes and photos need the local model.

**Privacy:** without signing in, your week, answers and settings stay in this browser. Signed in, they are also saved in a Supabase database in Singapore. Other students cannot open them, but I own the database and could technically see them. When you paste a daily plan, about four weeks of its lines go to an AI model at Cloudflare, without links, email addresses or names written like "Ms. Lee". Cloudflare [says](https://developers.cloudflare.com/workers-ai/platform/data-usage/) it does not keep the text or train on it. With the local AI, emails and photos go only to the model on your own computer. Nothing loads from YouTube until you open a topic’s previews or press play. YouTube then sees that visit like any other.

## Prior work and AI assistance

- **During the event:** the event opened on December 21, 2026 at 00:00 Vietnam time. The first commit here is from December 22, 03:18.
- **Before the event:** I had tools that collect my own Schoology and PowerSchool data, and a private AP practice site. My private copy uses the tools, and they are not in this repo. The extension was written during the event, using what those tools had taught me about the pages.
- **Who did what:** I chose the idea, features, look and rules, and rejected versions I did not like. Claude Code wrote most of the code. OpenAI Codex wrote much of the first planning engine, the first file parsers and the first storage code, and did some of the research. Claude and Codex did most of the testing. [BUILD-LOG.md](BUILD-LOG.md) marks who wrote each commit.
- **Built with:** React, Vite, Tailwind CSS, ts-fsrs, ical.js, csv-parse, the Temporal polyfill, Lucide icons, Newsreader and Geist, Vitest, mlx-vlm and Ministral 3 14B (Apache 2.0). Design rules are in [DESIGN.md](DESIGN.md).

*Semita* is Latin for "a path". AP is a trademark of College Board. Semita is not affiliated with College Board, Khan Academy, Schoology, PowerSchool, Google or the YouTube channels it lists.

## Licence

[MIT](LICENSE). Third-party licences are in [public/THIRD-PARTY-NOTICES.txt](public/THIRD-PARTY-NOTICES.txt).
