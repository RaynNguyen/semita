# Build log

How Semita was made, in order, from the first hackathon idea to the version submitted. All times are Vietnam time (UTC+7) in December 2026.

**Who did what.** I'm Ryan, a Grade 11 student, and this is my first hackathon. I directed the project: I chose the idea, the features, the look and the rules, tried the versions, and rejected the ones I did not like. I did not write the code by hand. Claude Code (Claude) wrote most of it, and OpenAI Codex wrote much of the first engine and did part of the research. Where this log says "agents", it means separate AI sessions working in parallel.

**Sources.** My saved messages to Claude, the git history of the app and of the planning folder, and Claude's replies for what happened when there was no commit. Quotes are my own words, shortened. Test counts are the ones reported at that moment.

**Left out.** Private school-account and grade details, app and terminal troubleshooting, account limits, and chats about other things.

## 1. Looking for an idea (Dec 21, 01:34 to Dec 22, 01:29)

**What I asked for.** Ideas for ForgeHacks that suit me and that I could finish in a week. Later I asked for proof that each problem is a recognised one, and a page to compare them.

**What happened.** Claude and Codex each researched ideas, and Claude built a local comparison page. Claude's first choices were Blur Before You Post and then Heat Call. After reading Codex's research it recommended PosterCheck, a tool that compares an event poster with its caption.

**What was rejected, and why.**

- **PosterCheck.** I asked exactly what problem it solved. Most people read the post and skip the caption, so almost nobody would have the problem. Claude agreed and dropped it.
- **VerifyFirst.** I felt it was useless.
- **Renewal Check.** This was the pick from a second, longer Codex run: a helper that checks whether a subscription is really cancelled. Codex itself rated the likely adoption as weak, and I asked Claude to look again.
- **Two ideas from Claude.** Claude tested one for market sellers' sales records and one for medicine safety against my question, "who has this problem?". Both failed.

At 01:26 I wrote that relying on AI to come up with ideas felt "really bad", and asked how to find one myself. Then I asked for a list of everything I had already made with Claude, in case one of those tools came from a real problem of mine. Several were study tools.

## 2. Choosing Semita (Dec 22, 01:42 to 02:33)

**What I asked for.** Combine my study tools into one free service in the Education track, with a Latin or Greek name of at most seven letters. It should track homework and exams, write accurate practice questions, make study plans, and help students catch up and get ahead. I wanted to "rely on AI as least as possible" and base the rules on research.

**What changed.**

- The name became Semita, Latin for "a path", and Claude made a local page showing the plan (`73be2e4`).
- I asked Claude to interview me. My answers set the main choices: a website, student data kept on the student's own device, AI models run locally, a research-based planner as the main feature, and Statistics as the demo.
- I asked for wrong answers to be broken down: which topic, why the choice is wrong, and how far it is from the right answer. That became the named mistakes and the number line in Practice.
- At 02:33 I described a student with one week to study who suddenly loses the next two days and has to "squeeze it back to five days". That became the main feature, the squeeze.

**What was rejected, and why.** I had asked for a "visual learner" setting. The research did not support matching teaching to learner types, so Semita only lets you choose how a mistake is shown. Codex's research run on study methods finished at 03:42.

## 3. Mockups: from Figma to the browser (02:36 to 03:29)

**What I asked for.** A visual plan that uses named design skills (instruction files for AI agents), then mockups in Figma.

**What changed and what was rejected.**

1. **First look, rejected.** Claude drew six screens in Figma. About the practice question I wrote: "It looks so AI. It's screaming AI."
2. **Second look, rejected.** Claude redrew it as a marked-up worksheet with graph paper and red pen. I did not like the font, or a diagram that appears before you answer. I asked for the old question design moved closer to the AP test app, a calendar like Google Calendar, more visuals, less small text and some texture. I also asked for "guessing" to be removed, because it means the same as "unsure".
3. **Figma dropped.** The Figma connection stopped being usable partway through, and three new calendar screens had a colour bug. Claude rebuilt every screen as a clickable page in the browser (`928c1d6`), which is the first commit of the app.

I accepted the browser version as a mockup. Its rules were written down in `DESIGN.md` (`404b88d`).

## 4. The engine (03:30 to 11:47)

**What I asked for.** Split the work between Claude and Codex and keep going while I slept. The next morning I asked for the engine to be checked before building on it.

**What changed.** Codex worked from written specifications in a separate copy of the code. It made the planner, the mastery score, FSRS review dates, the question generator, calendar edits, file import and saving (14 commits, from `2a148b9` to `18d6e84`). It stopped soon after 03:32 and sat idle until 11:10, so most of the engine was made in the morning.

**What was rejected, and why.**

- **The first squeeze.** With Monday and Tuesday blocked it put 330 minutes on Wednesday and moved all 11 sessions, even those on free days. Codex rewrote it so that only sessions on lost days move (`02aee59`).
- **Reviews on the lightest day.** That rule sent the weakest skill's review to the day before the test. Claude changed it to the earliest day with room (`6559929`).
- **The first mastery and review numbers.** One right answer moved a skill from 41% to 74%, and new cards came back within minutes. Smaller steps and whole-day gaps replaced them (`41c60cb`).
- **OpenStax pages.** The plan was to use the open textbook with the AI. Its notice asks for written permission first, so that was dropped.

Claude then connected the Plan and Practice screens to the engine (`ab339e9`, `5ad6a68`).

## 5. Five agents in parallel, and the local AI (12:00 to 12:30)

**What I asked for.** "Follow the plan. Start building", with many agents at once.

**What changed.** Claude first fixed the shared data shape (`bae48e4`). Then five Claude agents worked in separate copies: Planner, Today, Setup, Inbox and AI. A lead session merged each one after running its tests.

**The local AI and its test.**

- The planned model, Mistral Small 3.2, turned out to be text-only in the Mac version. Ministral 3 14B replaced it because it also reads photos.
- The first test cases and expected answers were committed before any scored run (`39671c5`). Prompts were tuned on half of the cases and then frozen (`4c7777c`). The other half was run once.
- On the unseen half the model read 10 of 12 emails exactly. One notes page gave no usable questions, so the question prompt was fixed and tested on four new pages (`e8cbf23`).
- Hidden instructions fooled it: only 1 of 3 such emails came out right. This is why Semita shows the quote and changes nothing until you confirm.
- The lead session found that any website could have asked the model server to read an image on the Mac, if it knew the file's path. The server now refuses other websites (`fbd5c66`).

**What was rejected, and why.** Live Google Calendar and Gmail connections were cut from the demo at this stage, because made-up data shows the same thing without a sign-in.

## 6. Review and fixes (12:30 to 12:56)

A new agent that had not built any of it reviewed the whole app and reported 12 problems. Most were fixed in `53b43ed`, `5edcda6` and `60f0327`. Examples: a review practised after a squeeze was never marked done, "I'm free tomorrow" was read as busy, and "United States History" was read as Statistics.

**What was rejected, and why.** Setup asked four questions about how you work, and the answers changed nothing. Claude suggested two choices that do something, I agreed, and they replaced the questions (`3fa9be8`): a start sentence, and mistakes shown as a diagram or text.

## 7. A copy I can use myself (12:57 to 14:34)

**What I asked for.** Make it a product I can launch, and let me study with my own material. Then: a tab to connect PowerSchool, Schoology and Google, a logo, and recommended YouTubers for each AP class.

**What changed.**

- A private mode with the real date and my own questions, which stay out of the repo (`f62ff01`). A gap that let other websites read those questions was closed (`9ee2d23`).
- The connections (`dc3c6a5`, `0707e2e`), the logo of a path bending around a busy day (`7bd913a`), and the Videos page (`e9e228e`).

**What was rejected, and why.** The first version asked me to paste a Schoology link and PowerSchool grades. I already had my own school tools, so I asked for those to be used (`ffac01b`). Reading Schoology course files was looked into outside the app and is not part of Semita.

## 8. Design review and four redesigns (14:58 to 15:45)

**What I asked for.** Several agents, each with a few design skills, working together on a plan for the look and the flow.

**What changed.** Seven design agents wrote ideas, argued and voted, and an eighth merged them into a plan (`9124b4c`). All seven agreed that the "Why?" note should stop opening by itself, because it covered a session that had just moved.

**What was rejected, and why.** I asked whether the plan was a unique design or only fixes. It was mostly fixes, so I asked for "ideas that changes things". Four agents each built a clickable concept (`feca081`):

| Concept | Idea |
|---|---|
| Page | The whole app as large type, with no boxes |
| Path | The week as a map, with one road that bends around busy days |
| Loom | Each course as a coloured thread, with busy days pinched shut |
| Tray | The week as a chest of drawers, where a busy day is a shut drawer |

Claude recommended Tray. I rejected all four: "none of these design actually work as a product". I also liked the old colours more. I asked for the original design to be improved, starting with empty space, spacing, structure and centering.

At 15:25 I also gave Claude my own guide to AP YouTube channels, and my picks replaced Claude's in the courses it covers (`30287ce`).

## 9. Spacing pass (15:45 to 15:50)

`2ce6f9d` kept the colours and fonts. Today, Plan, Inbox and Notes now fill the window, titles line up, Settings is centered and calendar text is larger. It also built the agreed fixes: sessions slide one after another, dashed outlines stay at the old places, a line says "4 moved · 1 shorter · all 11 kept", and the "Why?" note opens only on a click.

## 10. Courses & accounts (16:10 to 16:15)

I asked for a place to enter all my courses and connect my accounts: "shouldn't there be a page for us to add those connections". Connections had existed only in the private copy, and courses only in setup. `66e06f4` put both on one page in the sidebar. You can type any course name. The demo reads files there and connects to nothing.

## 11. Harsh reviews and fixes (16:22 to 16:50)

**What I asked for.** Finish and submit the same day: this log, the README, the write-up, screenshots and a demo link. I also asked for many agents to audit the project from the outside, find flaws and missing features, and be harsh about it.

**What changed.** Separate agents reviewed it as a student, a judge, a first-time visitor, a privacy checker and a bug hunter. The judge gave it 47 out of 100. Claude then fixed the worst problems:

- Due dates outside this week used to disappear. Now one list shows them all, and one click plans time for each.
- The website had no AI to show. It now replays answers recorded from the real model, says so, and sends nothing to a server.
- A date changed by an email was lost at the next school update. A finished session on a past day could be moved. Similar course names could be mixed up.
- More phrases about busy days are understood without AI.
- Practice ended without a score. It now shows one.
- The first screen did not say that the student is made up. It does now.

I also had Codex test the fixed version separately. It rehearsed the whole demo and found that two assignments for the same course on the same day counted as one, so the second never got study time, and changing one date changed both. Its fix and its test are in the app.

**What was not fixed.** Homework gets time only when you ask for it. The planner still covers one week. There is no phone layout. When a test moves earlier, the practice test gets shorter to fit.

## 12. More features, then a long run of testing (17:12 onwards)

**What I asked for.** At 17:17 I felt Semita lacked features. I asked for research on what a service like this should offer, and for the AP classes to be split into units and topics with videos, practice and notes. At 17:54 I asked Claude to keep testing, fixing and adding things until I came back.

**What was added.**

- Class pages for four AP classes, with videos, notes, questions and a button that plans a whole unit (`a2924e7`).
- A phone layout, and practice questions for 44 calculation topics where code works out the answer (`dea90c3`).
- Busy hours: "busy tomorrow 4 to 6" blocks only those hours (`5efedc4`).
- Topics that do not fit this week now wait and are planned when the next week starts (`23590da`).

**How it was tested.** Tests that try random weeks, random clicks in three browser engines and damaged files. One agent reviewed the code. Another answered 88 practice questions without seeing the answers, and all 88 matched, but it found unclear wording and wrong choices too close to the answer. A third tried to break into the app.

**What the tests found.**

- A new session could show as done because it took the place of a finished one.
- Topics could be planned out of order, and saving a page of notes twice doubled its questions.
- A pasted video link loaded YouTube before anyone pressed play.
- One impossible repeating event in a calendar file froze the page for 40 seconds.
- Another program's page on the same computer could use the local AI.

All of these are fixed.

**What two cold testers found.** Two AI agents used the live site with no introduction, one as a judge and one as a student. The judge nearly missed "I'm busy", so it is now on Today. One tap could remove a class for good, so there is now an undo (`90295ff`).

**Tricks in emails.** One line in the prompt, meant to stop hidden instructions, also made the AI drop real schoolwork. The reader now removes lines written to a machine first (`5b0db64`). On 24 emails it had not seen, it resisted all 10 tricks and got 10 of 14 ordinary emails right.

**What was not fixed.** The limits are listed in the README. No student has used Semita for real studying yet.

## Everything I asked for

Each row is one request, or several sent together.

### Before Semita

| Time | Request | Result |
|---|---|---|
| Dec 21, 01:34 to 01:36 | Brainstorm hackathon ideas that suit me | A ranked list. Blur Before You Post, then Heat Call, came first |
| 02:33 | Judge Codex's finalists and recommend one | PosterCheck recommended. I had not decided |
| 02:40 | Build a local page to compare the ideas | Built, kept on my computer |
| 03:27 | Give the page its own project and open it | Done |
| 20:06 | Explain the ideas I like, with proof that each problem is recognised | Page updated with sources and a shortlist |
| 20:16 | Choose between my three | PosterCheck recommended again |
| 20:28 | Show me the page with my chosen ideas | Opened |
| 20:31 | Say exactly what problem PosterCheck solves | Explained |
| 20:43 | PosterCheck's problem is not real. Write a long research prompt for Codex | PosterCheck dropped, prompt written |
| 20:45 | Which Codex settings to use | Answered |
| Dec 22, 00:51 | Read Codex's new research | Its pick was Renewal Check |
| 01:03 | Check that research and find a better idea | Key claims checked. Two new ideas tested, both failed |
| 01:17 | Replace the old ideas on the page with the new top five | Done |
| 01:26 | How can I come up with an idea myself? | A list of practices, starting from my own week |
| 01:29 | List everything I have made with Claude | The list that led to Semita |

### Semita

| Time | Request | Result |
|---|---|---|
| Dec 22, 01:42 | Combine my study tools into one free service, name it, and plan the features and research | Semita named and planned |
| 01:54 | Show the plan as a local page | `73be2e4` |
| 02:07 | Interview me about what I want | Rounds of questions, answered at 02:15 and 02:26 |
| 02:15 | Research what schools use, accept photos and PDFs, make the planner the main feature, build a website | Research done. Photos of notes built. PDF upload not built |
| 02:26 | Keep data on the device, run AI locally, analyse why each wrong answer is wrong | Built in the engine, Practice and storage |
| 02:33 | Let students change the deadline or say they lost days | Became the squeeze |
| 02:36, 02:38 and 02:51 | Plan the look with a list of design skills | Skills listed in the plan, some used |
| 02:41 | Can we use Rattle and Rune? | Not used in Semita |
| 02:46 and 02:50 | Make the mockups in Figma | Six screens drawn |
| 02:57 | It looks AI-made. Use the design skills and list them all | Practice question redrawn, skills listed |
| 03:06 | Go back to the old question design, closer to AP. Make the plan like Google Calendar. Diagram only after answering. Drop "guessing". More visuals and texture | All screens rebuilt in the browser, `928c1d6` |
| 03:21 | Good as a mockup. Add and remove events, and note every design skill | Skills noted then. Event editing built in `12cb015` |
| 03:23 and 03:25 | Decide what Claude and Codex should each do overnight | Split agreed |
| 03:28 | Approve | `404b88d`, and Codex started the engine |
| 03:31 to 03:34 | Is that all? Let Codex work without stopping to ask, and check both | Codex restarted. It stalled soon after |
| 11:07 | Check on them | Research finished. Engine half done, then resumed |
| 11:26 | Check the engine | Bad squeeze found and fixed, `02aee59` |
| 11:32 | Is everything complete? Can we start? | Last rule fixed, `6559929` |
| 11:34 | Split the tasks by which model suits them, and build | removed, `ab339e9`, `bd291df`, then six Codex tasks |
| 11:46 | Check | All six tasks merged. Practice connected, `5ad6a68` |
| 12:00 | Keep solutions small, and build the plan with many agents | Five agents, `bae48e4` to `1e48124` |
| 12:46 | What is left? | List given. The reviewer's findings were then fixed |
| 12:55 | Do it (replace the setup questions) | `3fa9be8` |
| 12:57 | Make it launchable, and use my own material so I can study with it | `f62ff01`, `9ee2d23` |
| 13:24 and 14:26 | Resume after a dropped connection | Work continued |
| 13:55 | A tab to connect PowerSchool, Schoology and Google | `dc3c6a5`, `0707e2e` |
| 14:12 | Design a logo with a design skill | `7bd913a` |
| 14:12 | Recommend YouTubers for each AP class | `e9e228e` |
| 14:22 | Use the school tools I already have | `ffac01b`, `54a1c30` |
| 14:28 and 14:36 | Do PowerSchool and Schoology have an API, and can one be made for me? | Looked into. Nothing added to Semita |
| 14:47 | Can we reach all three services now? | In my private copy, yes for the two school tools. Google needed my link |
| 14:50 | Reach Schoology materials as well as the calendar | Possible by hand, outside Semita. Not built into the app |
| 14:52 and 14:58 | How many design skills are there? Name them | Listed |
| 15:00 | Have several agents with different skills make a UI plan | `9124b4c` |
| 15:13 | Is the plan unique, or only fixes? I want unique designs | Four concepts, `feca081` |
| 15:14 | What should Codex do meanwhile? | A submission-prep prompt was written. No sign that it was started |
| 15:16 | What is left before submission? | List given |
| 15:25 | Here is my own guide to AP YouTubers | `30287ce` |
| 15:45 | Use none of the four. Keep the old colours and improve spacing, structure and centering. What is left? | `2ce6f9d`, and a checklist |
| 16:10 | A page to enter all courses and connect accounts | `66e06f4` |
| 16:15 | Where are we, apart from the video? | List given |
| 16:22 | Finish and submit today: README, a log of every comment and change, write-up, demo link, screenshots and harsh reviews | Section 11 |
| 16:46 | Publish the code and put the demo online | `d63ce31`, `122a888` |
| 16:52 and 17:03 | Keep the video under two minutes, and open it with a short launch film | Script written. No video yet |
| 17:12 | Use the fix Codex found | `30a1d14` |
| 17:17 | Research missing features. Split AP classes into units and topics with videos, practice and notes | Section 12 |
| 17:21 | Build it for all the AP classes I take, and use that for the demo | `a2924e7` |
| 17:54 | Keep working until I am back: test, try to break in, fix, add features and improve the script | Section 12 |
| 19:20 | Remove the notes box beside the video, because it is a useless feature | `9b4d37f` |
| 19:24 | Ask if Semita can use the Gmail API | Not built yet |

## Every commit

142 commits in the app and 3 in the planning folder. The commits that only add this log and the README are not listed. "Written by" follows the co-author line on each commit. The 14 marked Codex have no Claude line and were made in Codex's copy of the code. Merges only join work done in parallel. This public copy has the same commits with a private email address and two internal hand-off files taken out. After 17:13, one commit here can combine several from my private copy.

### The app

| Time (Dec 22 to 26, in order) | Commit | Written by | Change |
|---|---|---|---|
| 03:18 | `928c1d6` | Claude | Semita browser mockups: Google Calendar planner with squeeze, AP-style practice, dashboard, onboarding |
| 03:29 | `404b88d` | Claude | Add DESIGN.md from approved mockups and morning handoff |
| 03:30 | `2a148b9` | Codex | Install Vitest and ts-fsrs for the planner |
| 03:31 | `f622542` | Codex | Score catch-up tasks, update skill mastery and rate FSRS cards |
| 03:32 | `2cdfc7a` | Codex | Schedule sessions and weak-skill reviews around school and learned slots |
| 11:10 | `51094f3` | Codex | Generate seeded AP Statistics questions and diagnose tagged mistakes |
| 11:11 | `5d4a7b4` | Codex | Pick three next-unit questions as a deadline-constrained pretest |
| 11:11 | `27813d6` | Codex | Reserve scarce pre-exam slots for required weak-skill reviews |
| 11:11 | `7f18bd7` | Codex | Document engine defaults, limits and verified failure and recovery |
| 11:26 | `02aee59` | Codex | Keep allowed sessions fixed and balance displaced work within daily limits |
| 11:33 | `6559929` | Claude | Place displaced reviews on the earliest day with room, after deadline work |
| 11:36 | removed | Claude | Add Codex task list with exact expected results (hand-off file, not public) |
| 11:37 | `ab339e9` | Claude | Run the Plan screen's squeeze on the real engine |
| 11:38 | `bd291df` | Claude | Shorten the SE review title so it fits its calendar block |
| 11:39 | `41c60cb` | Codex | Use small mastery updates and schedule FSRS reviews in whole days |
| 11:40 | `5616208` | Codex | Expose keyed practice choices and worked solutions for seeded and fixed questions |
| 11:41 | `2925db6` | Codex | Add immutable calendar edits with quarter-hour snapping and conflict checks |
| 11:42 | `564fc04` | Codex | Recover only missed sessions and schedule ranked catch-up work from the current minute |
| 11:44 | `f68d608` | Codex | Import fictional Schoology calendars and mock grade CSVs and merge matching work |
| 11:46 | `18d6e84` | Codex | Save versioned study snapshots locally and reject corrupt reads and replacements |
| 11:47 | `5ad6a68` | Claude | Run the Practice screen on the real question, mastery and review engine |
| 12:03 | `bae48e4` | Claude | Freeze the shared state, AI types and routes before parallel work |
| 12:05 | `c3f6ccf` | Claude | Keep earlier blocked days empty in every replan, and follow hash links |
| 12:08 | `4ecffc2` | Claude | Read emails into confirmed plan changes and notes photos into questions |
| 12:08 | `e6ed001` | Claude | Read school files and add only new work to the week |
| 12:09 | `b2e9434` | Claude | Make setup work from courses to imported schoolwork |
| 12:09 | `39671c5` | Claude | Read emails, busy text and notes with a local model, with fixed test cases written before any run |
| 12:09 | `d03d0e2` | Merge | Merge branch 'swarm/setup' |
| 12:09 | `e1a02be` | Claude | Quiet the reread button and name unplaced sessions plainly |
| 12:10 | `9662711` | Merge | Merge branch 'main' into swarm/inbox |
| 12:10 | `8c40676` | Claude | Use the engine's blocked days in Inbox and say the accounts are not connected |
| 12:10 | `830a2fd` | Claude | Use the engine's blocked days when an email moves the test |
| 12:11 | `3a211af` | Merge | Merge branch 'swarm/inbox' |
| 12:11 | `54d273a` | Claude | Run Today, Practice and Settings on the saved study state |
| 12:12 | `2f1edb9` | Claude | Read simple busy phrases and squeeze around every blocked day |
| 12:13 | `12cb015` | Claude | Make the Plan screen an editable calendar on the shared week |
| 12:14 | `9a3c58e` | Claude | Note the limits of session and done matching |
| 12:15 | `c563c94` | Merge | Merge branch 'main' into swarm/today |
| 12:15 | `174124c` | Claude | Fit the day field and keep one floating panel open at a time |
| 12:16 | `b23e619` | Claude | Switch screens instantly on sidebar clicks |
| 12:17 | `4c7777c` | Claude | Freeze the AI prompts after tuning on half of the test cases |
| 12:19 | `e8cbf23` | Claude | Keep question text plain, and add four unseen notes pages to test that fix |
| 12:20 | `ac7104a` | Claude | Refuse a test date more than a year away |
| 12:21 | `87cd48e` | Merge | Merge branch 'main' into swarm/planner |
| 12:21 | `e458c24` | Claude | Let a squeeze skip time already past today, and reword the study-hours refusal |
| 12:22 | `e5895f4` | Claude | Record the AI accuracy results and setup steps |
| 12:23 | `6a4dba3` | Claude | Keep finished sessions in place and replan with the mastery Practice saved |
| 12:23 | `3915488` | Merge | Merge branch 'main' into swarm/planner |
| 12:24 | `54f390b` | Claude | Name the ambiguous questions in the AI results |
| 12:24 | `fab8f18` | Merge | Merge branch 'swarm/ai' |
| 12:25 | `b8fe7d4` | Claude | Keep a squeeze out of the part of today that has passed |
| 12:25 | `ebc2a73` | Merge | Merge branch 'main' into swarm/planner |
| 12:27 | `fbd5c66` | Claude | Refuse model requests from other websites, and take the course from the sender when the email does not name it |
| 12:27 | `91993d9` | Merge | Merge branch 'swarm/planner' |
| 12:29 | `1e48124` | Claude | Replan Inbox changes through the same squeeze as the Plan screen |
| 12:52 | `53b43ed` | Claude | Finish a moved review, plan the next one, and stop misreading other courses and free time |
| 12:52 | `5edcda6` | Claude | Describe the finished app in the README, and drop internal handoff files |
| 12:54 | `60f0327` | Claude | Warn about shortened, late and out-of-week work, and tighten date and file limits |
| 12:56 | `3fa9be8` | Claude | Replace the unused trait questions with two choices that work |
| 13:08 | `f62ff01` | Claude | Add a private mode with the real date and your own questions |
| 13:30 | `9ee2d23` | Claude | Refuse requests from other websites and save the first week at once |
| 14:09 | `dc3c6a5` | Claude | Connect Schoology and Google Calendar, paste PowerSchool grades, and plan around events |
| 14:14 | `0707e2e` | Claude | Keep due days and cancellations right after a sync, and refuse other local apps |
| 14:15 | `7bd913a` | Claude | Add the Semita logo: a path that bends around a busy day |
| 14:18 | `e9e228e` | Claude | Recommend YouTube channels for each AP class |
| 14:28 | `ffac01b` | Claude | Use the student's own school tools for Schoology and PowerSchool |
| 14:34 | `54a1c30` | Claude | Keep a restored backup when a school update lands at the same time |
| 15:26 | `30287ce` | Claude | Use Ryan's own YouTube picks for eight AP courses |
| 15:50 | `2ce6f9d` | Claude | Fill the window, align every screen and make the squeeze readable |
| 16:15 | `66e06f4` | Claude | Add a Courses & accounts page with typed-in courses |
| 16:43 | `5d6fdb6` | Claude | Keep edited dates, finished work and later due dates, and read more busy phrases |
| 16:43 | `0535d50` | Claude | List every due date, plan time for each one, and show a score after practice |
| 16:43 | `be3559d` | Claude | Answer the samples with recorded AI on the website, send nothing to a host, and refuse framing |
| 16:46 | `d63ce31` | Claude | Add the MIT licence |
| 16:47 | `122a888` | Claude | Keep injected analytics off the website |
| 17:13 | `30a1d14` | Claude | Keep two assignments due the same day apart |
| 17:45 | `a2924e7` | Claude | Classes: every unit and topic of four AP classes, with videos, notes, questions, planning and tests |
| 17:46 | `ed2f78f` | Claude | Drop a Chemistry 3.8 video that mostly covers 3.7 |
| 18:28 | `4b481e9` | Claude | Fix bugs found by random testing and review: topic order, repeated saves, videos that loaded by themselves, keyboard focus |
| 18:46 | `dea90c3` | Claude | Phone layout, and practice questions worked out by code for 44 topics |
| 18:51 | `5efedc4` | Claude | Block part of a day: "busy tomorrow 4 to 6" |
| 18:56 | `cf19d52` | Claude | Stop endless calendar repeats, and let only Semita's own page use the local AI |
| 19:01 | `23590da` | Claude | Topics that do not fit wait for next week, and a new course never renames a removed one's sessions |
| 19:08 | `5dbae41` | Claude | Show a loading line on slow connections instead of a blank page |
| 19:16 | `88c0823` | Claude | Fit tablets and half-width windows, and keep the focus ring off the whole page |
| 19:22 | `9b4d37f` | Claude | Remove the notes box beside the video, and give the video the space |
| 19:38 | `90295ff` | Claude | Put "I'm busy" on Today, undo for a removed class, and clearer AI and score lines |
| 19:53 | `5b0db64` | Claude | Read emails in two steps, tested on 72 new emails, and show where a moved session was before |
| 19:59 | `e352e67` | Claude | A cancelled email removes the right due date and says which one, and phone fixes |
| 20:06 | `0b44139` | Claude | Keep the light review last when a test moves up, and fix rounding and late work |
| 20:09 | `5845ed0` | Claude | After a squeeze, say what the dots are, and show a phone the first day something moved to |
| 20:13 | `a919ab6` | Claude | Practice: small numbers in scientific notation, matching decimals in pH, and a clearer hint |
| 20:19 | `078038d` | Claude | Test the edges of a day, busy hours and due dates, and record a question prompt that was not kept |
| 20:23 | `168a44d` | Claude | Let the site compress its files again, and stop the page jumping as it loads |
| 20:37 | `535e9f8` | Claude | A partly planned unit says Plan the rest. On phones the planned time sits under its topic and the calendar no longer jumps after a squeeze |
| 20:53 | `b0f88b1` | Claude | On phones the screen moves to the answer or the email result when it arrives. Fixes from a design review: a label on the study chart, full topic names, tidier unit rows, darker hint text |
| 20:59 | `e5360b2` | Claude | The main steps work with only a keyboard, long session names show in full, and Add it myself puts the cursor in its first box again |
| 21:04 | `3f52b93` | Claude | Imported calendar files use the student's own time zone. Before, late-evening work moved to the next day for anyone in the US |
| 21:11 | `a5344ba` | Claude | A shorter README with screenshots. Setup for a private copy has its own page |
| 21:12 | `6ee8a63` | Claude | The README diagram runs top to bottom, so it can be read |
| 21:30 | `4f78bdc` | Claude | When the AI misses a plain deadline in an email, it is asked again. 60 new test emails: 40 of 40 unseen ones right |
| 22:09 | `38625b2` | Claude | Practice by course and topic, finished units, video previews and playlists, light and dark switch, July to December dates in emails |
| 22:40 | `595b491` | Claude | Homework page: everything due in one list, late work first, tick it off, plan time, undo. Base for accounts (sign-in is not open yet) |
| 23:31 | `502faef` | Claude | Merged the accounts code with sign-in hidden, fixed what a security review and a new-student test found |
| 03:05 | `4503f40` | Claude | Opened accounts to every student: sign in with Google, week saved online, delete any time |
| 03:16 | `9d75222` | Claude | Classes shows every course again after an import, and a planned review opens its topic instead of a dead link |
| 10:31 | `81eb68b` | Claude | Added a Chrome extension that brings a student's own courses, grades and due dates from Schoology and PowerSchool |
| 11:08 | `3b8af67` | Claude | Checked the extension in a real Chrome; its first count now leaves out old and handed-in work |
| 12:11 | `3c2d0f0` | Claude | Planned ten kinds of tests, then fixed seventeen faults that turned up, among them doubled homework and backups over a damaged save |
| 14:21 | `e6f7207` | Claude | Ask who is signed in before adding school courses, fix 17 faults the new tests found, and add whole-visit, random and code-breaking tests |
| 18:22 | `25cca1a` | Claude | Finish the planned tests; fix lost homework on a double click, a freeze on big files, and planned time left behind when school moves a date |
| 18:55 | `db5ecf5` | Claude | Daily plans: paste a teacher's plan, an open model on Cloudflare finds the homework and tests, and you choose what to add |
| 20:37 | `7b62296` | Claude | README rewritten around using the website, with running a copy further down |
| 20:50 | `a818599` | Claude | Daily plans: sheets with a row between the column names and the first date keep their block names, due dates and first homework |
| 23:41 | `6abd862` | Claude | New look: near-black and white with one blue, a charcoal dark mode, clearer borders and contrast, and course colors on the edge of each session. Also asks before bringing back work deleted after a save with a lost reply |
| 23:59 | `abb73aa` | Claude | Brighter course colors on dots, session edges and dashed outlines; small text keeps the darker shade |
| 00:21 | `1dbdc8f` | Claude | New logo: a path through an open book, explained in the README. Two tests no longer depend on the day they run |
| 00:29 | `43e6285` | Claude | Black instead of blue, the logo has nothing around it, and links in text are underlined |
| 00:41 | `e3ebfb7` | Claude | The week chart on Today shows minutes, course colors and each day's sessions |
| 01:21 | `32af1d5` | Claude | Course colors are one quiet family led by iris, green is gone, and a right answer shows a tick |
| 02:26 | `d8c3160` | Claude | Home-screen icon for phones and a PNG tab icon; the icon address changed so browsers stop showing a cached old one |
| 02:35 | `5bcfe06` | Claude | Daily plans: no blank space under the app when a plan form is open (a hidden status line made the page taller than the screen); PNG tab icon dropped |
| 02:39 | `85d1500` | Claude | README rewritten from a fresh read of the whole project, with separate fact and style reviews |
| 03:14 | `8cbac02` | Claude | Read from Google for daily plans (drive.file + Picker), security header widened for Google |
| 03:19 | `5c91039` | Claude | Google browser key moved to a git-ignored file and replaced |
| 03:28 | `04a0121` | Claude | README line for the Google key file |
| 04:16 | `44ad094` | Claude | No key is kept in the repository: the site gets its three public values from an ignored file when it is built, and the plan server gets the database key as a Worker secret |
| 04:54 | `e48529b` | Claude | An edit or a close during a plan read drops that read before it reaches the AI; Google's permission running out, its window being closed and its file window failing each get their own message; the plan server counts a body as it arrives |
| 15:22 | `495e2ce` | Claude | Read from Google looks at every tab of a sheet instead of only the one the link opens, reads the one with classes coming up, and names it |
| 01:26 | `3dbf27b` | Claude | Daily plans are read from the last class to the end, in the column of the block PowerSchool gives the class, and the result shows the exact text the AI got. Weekly lists and some week grids are read, and grids that can't be placed give no dates |
| 05:28 | `6c7b261` | Claude | Daily plans: a date with a note under it counts as a class day, a plan that has ended keeps its link without an error, and "no class dates" shows the first line read. PowerSchool names a different sign-in and asks. Add homework has Cancel, and Plan sessions made for a skill open its videos |
| 07:04 | `59eb49d` | Claude | A session opens with what it is, why it is there, videos, notes, practice and a lock. My week holds study hours, a daily limit and a re-plan. Busy times by the hour, a homework table with filters, grade history by school year, a Daily plans tab, Micro and Macro as one class. Missed sessions move to free times with Undo. One button checks all linked plans. 382 practice questions copied from open sources with credit: 171 of 224 topics now have some |
| 07:18 | `82691d1` | Claude | The old Daily plans buttons on Homework and Classes are gone, because Daily plans has its own place in the menu |
| 07:30 | `3e3e597` | Claude | README wording: the copied practice questions come from five sources that allow it |
| 18:45 | `8dd7ec8` | Claude | 106 AI-written practice questions for the 53 topics no open source covers, two each, marked "Written by AI". A second agent answered them without the key; no teacher checked them |
| 02:49 | `bf416b8` | Claude | README rewritten: it opens with keeping schoolwork organized and the Today page, and busy days are one feature near the end |
| 05:04 | `7cdfc12` | Claude | On a computer every page now stands on one 12-column grid, so titles and cards start and end on the same lines. Phones look the same as before. A new check measures 16 pages at four window sizes |
| 16:49 | `fca8cc1` | Claude | The privacy page says what Disconnect keeps and can be scrolled with the keyboard. The licence file lists every package the site ships and the copied questions name their books' authors. The README says which Node.js version works |
| 17:01 | `90bfbc1` | Claude | The privacy page, the extension's window and its README now name scores, absences, tardies and grade history among the things the extension reads |
| 17:10 | `46e8211` | Claude | The row before this one was wrong about the extension's window: it left out scores, tardies and grade history. It names them now, and a test compares the window, the privacy page and the README |
| 18:08 | `aa0c0ab` | Claude | Four reviewers who had never seen the project read everything. Fixed: the busy box gives examples, the AI test record names commits that exist here, and the privacy texts say that only one word after a title is removed |
| 18:20 | `066005d` | Claude | I asked for every warning in the README and the YouTube description: school rules, PowerSchool's terms, age and parents, privacy laws, other people's information, AI mistakes, honest work and copied questions |

### The planning folder

This folder is separate and is not part of the app.

| Time (Dec 22) | Commit | Written by | Change |
|---|---|---|---|
| 01:57 | `73be2e4` | Claude | Semita plan: local page that shows the features, research questions and demo plan |
| 15:12 | `9124b4c` | Claude | UI plan from the seven-designer review |
| 15:41 | `feca081` | Claude | Four clickable design concepts for Semita |
