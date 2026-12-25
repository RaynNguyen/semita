# Semita design

The source of truth for how Semita looks. The values live in `src/index.css`; this file explains them.

## Direction
- **Quiet like an Apple store page, dense like a tool.** Near-black and white, and color only where it carries meaning (course, warning, why).
- **Operate mode.** Students come here to get a task done, so familiar patterns win: the planner copies Google Calendar, and Practice follows AP's Bluebook test app. Those layouts are part of the features, and a restyle must leave them alone.
- **Fewer words, more pictures.** Show a fact as a bar, dot, timeline or hatch whenever one exists. Don't add small text just to fill space.

## Color (light / dark follow the device until the student picks one)
| Token | Light | Dark | Use |
|---|---|---|---|
| bg | #F5F5F7 | #1C1C1E | page. Dark is charcoal, never black, because students read it for hours |
| surface / surface-2 | #FFFFFF / #ECECF0 | #272729 / #323235 | cards / tracks, selected rows, disabled buttons |
| ink / muted | #1D1D1F / #636368 | #F0F0F2 / #A8A8AD | text / secondary text |
| line / edge | #D9D9DE / #86868B | #3E3E42 / #7C7C82 | hairlines / the edges of fields and anything a student must see to use |
| accent (+ wash) | #1D1D1F (#E4E4E9) | #F0F0F2 (#3A3A3F) | main action, links, today, progress, keyboard focus. Same as ink, so a link in text is always underlined. Dark uses dark text on it |
| ok (+ wash) | same as ink (#E4E4E9) | same as ink (#3A3A3F) | a correct answer: a filled gray row with a thick ring, a check in the badge and the word "Correct". A chosen answer has a thin ring and no fill |
| why (+ wash) | #945C00 (#F6ECD3) | #F5BE48 (#342700) | "Why?" dots and notes only |
| miss (+ wash) | #9F0021 (#FCE8E8) | #FF6B6E (#432426) | wrong answer, falling behind, day over limit |
| stats / chem / lit / span / calc / econ | iris / teal / rose / clay / blue / plum, each with a wash. One family: the same strength of color, close in lightness. No green | lighter in dark | course color on events and chips. Iris is the one seen most |

`src/colors.contract.test.ts` holds every pair to WCAG AA. The course colors are quiet on purpose, so some pairs are hard to tell apart with red-green color blindness (rose and teal most of all). Color is never the only cue: every session shows its title, and the week bars list the day's sessions by name underneath. A student's own courses take colors in the order iris, teal, clay, blue, rose, plum, so the two darkest, blue and plum, are not neighbors. Gray is not a course color: beside ink it reads as switched off.

A student can list up to twelve courses. There are six course colors, so the seventh onward shares one, and the course name is always shown where it is chosen.

Each course has two shades: a dark one for small text on its wash, and a brighter `-dot` one for dots, session edges and dashed outlines, which only need 3:1. Each course color is used as text on its own wash. Never put white text on a course color. No state is shown by color alone. Fills that are data carry the class `mark`, which keeps them visible in high-contrast mode.

## Type
- **San Francisco** through `-apple-system` on Apple devices, **Geist** (variable, self-hosted through Fontsource) everywhere else.
- Headings and big numbers are 600 with tight tracking. Everything else is 400 or 500. Sentence case everywhere. Numbers use `tabular-nums`.
- **Banned:** serifs, handwriting fonts and monospace used for decoration.

## Layout
- Every screen starts with a 30px title at the same place, 32px from the sidebar.
- Every page sits on one grid of 12 columns, 20px apart, inside 32px margins (`pageGrid` in `src/ui.ts`). Blocks begin and end on those columns.
- Today splits 7 and 5. A class splits 8 and 4, and so do a topic's video and list; its questions take the video's 8, or all 12 under 1280px. Inbox is 4 and 8, or 3 and 9 from 1280px. Notes is two halves. Plan, the class list, a unit, the practice list and Homework take all 12.
- Lists of settings, Daily plans, Courses & accounts, Privacy, a course from school and a class without units are one block of rows from the first column (`pageRows`): 12 columns, 10 from 1280px, 8 from 1440px.
- A practice question sits in a centered card on the grid. Setup is the form on 7 columns and the drawing on 5.
- Cards use 24px of padding. No text is smaller than 12px.

## Phones (under 1000px)
- The sidebar becomes a top line (logo, "Made-up student: Linh") and a bottom bar: Today, Plan, Classes, Practice, More.
- Screens are one column. Plan shows one day on the same grid, picked from seven day buttons (date, load bar, session count). Sessions move through their popover, not by dragging.
- Popovers, the "Did you mean?" bar, and notices are sheets above the bottom bar.
- Touch targets are 44px, inputs 16px, no text under 12px. From 1000px up it is the desktop layout.

## Texture
- **Hatching** (`.hatch`, 135° lines 7px apart) marks time you cannot use: school hours, and days the student marked busy. Hatching always means unavailable time, never decoration. There is no other texture.

## Components
- **Week grid** (Google Calendar):
  - a 56px hour gutter, an hour grid from 2 to 10 PM at 68px per hour, and a block height equal to the session length. The hour height grows from 68px up to 96px so the grid fills the window
  - each day header shows the weekday, the date (today in an accent circle) and a 4px load bar, which turns miss-red over the 100-minute daily limit
  - deadlines sit as chips in an all-day row
  - events are rounded 6px course-wash blocks with a solid 3px course-color edge on the left and the title, plus the time when the block is 36px or taller
  - after a squeeze, each old place keeps a dashed course-color outline and the line under the title says what happened ("4 moved · 1 shorter · all 11 kept"), for as long as Undo squeeze is offered
- **Why:** a 10px amber dot with a 2px surface ring on every changed block. The popover never opens by itself. Clicking the block opens one popover ("Why here?" plus one sentence). There is never a permanent row of notes.
- **"Did you mean?" bar:** floats over the grid on a solid surface. It holds the typed text, the plain-words reading of it, and "Pick dates" / "Squeeze my week". The days it would block get a dashed accent outline on the grid.
- **Week in minutes (Today):** minutes sit above each bar, bars are stacked in course colors, and picking a day lists its sessions. One line says how much is planned for the test above it.
- **Practice:**
  - the first screen is a chooser: the planned review, then one button per course, then that course's topics by unit
  - the question card follows Bluebook: a number box, a "Mark for review" bookmark, an ABC button for crossing out choices, and 4 choices with circled letters
  - confidence is just **Not sure / Sure**
  - the feedback column (the mistake, the number line showing how far off the answer was, the mastery change and the next review) appears only after Check. No diagram before the student answers.
- **Classes:** plain lists, never a drawn path. One block per topic: a full accent block for known, half height for started, a thin baseline for not started. The same three states are a 20px dot in lists, always with a text label for screen readers. A topic page has the video on the left, at two thirds of the width, and the list of videos and the practice button on the right. The video is a play button until it is pressed. In a unit, the arrow at the end of a row opens picture previews under that topic; hovering or **Preview 5 s** plays five silent seconds, and a click opens the video over the page.
- **Buttons and fields:** `src/ui.ts` has the shared looks. Actions are pills that shrink to 96% when pressed; fields have 10px corners and an `edge` border. Calendar blocks, answer choices and list rows are buttons too, and never get the pill or the press.
- **Cards:** 18px radius, 1px line border, never one card inside another. Floating things (popover, menu, dialog, notice) add one soft shadow.
- **Logo:** `src/Logo.tsx`. An open book with a path cut down its middle, bending into an S, because *semita* is Latin for "path". Flat, one color (accent), mark left of the wordmark. The browser icon is the same drawing with nothing around it, light on a dark browser. The extension icon has a thin white edge instead, because Chrome cannot switch it.
- **Icons:** lucide at 16–18px with a 1.75 stroke, colored like their text.
- **Illustration:** isometric line drawings in Hairline's style (one ink stroke weight, the page color as fill, one accent stroke). Use them for empty and onboarding moments only, never on working screens.

## Motion
- During the squeeze the busy hatch fades in (200ms), then the moved blocks slide one after another, 80ms apart (500ms each, `cubic-bezier(.2,0,0,1)`). With reduced motion there is no slide: moved blocks fade in over 200ms. The squeeze is the only big animation.
- Hover changes color only. Pressing an action button shrinks it slightly, unless the device asks for reduced motion. Nothing loops.
