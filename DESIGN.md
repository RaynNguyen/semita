# Semita design

The source of truth for how Semita looks. It is taken from the browser mockups Ryan approved on 2026-12-22 (commit 2b47c63). The values live in `src/index.css`; this file explains them.

## Direction
- **Calm study desk.** A warm paper background, one deep green accent, and color only where it carries meaning (course, warning, why).
- **Operate mode.** Students come here to get a task done, so familiar patterns win: the planner copies Google Calendar, and Practice follows AP's Bluebook test app.
- **Fewer words, more pictures.** Show a fact as a bar, dot, timeline or hatch whenever one exists. Don't add small text just to fill space.

## Color (light / dark follow the device)
| Token | Light | Dark | Use |
|---|---|---|---|
| bg | #F5F2EC | #161816 | page |
| surface / surface-2 | #FFFFFF / #EFEBE3 | #1E211F / #272B28 | cards / tracks, segmented controls |
| ink / muted / line | #1E2226 / #5E636A / #E2DDD3 | #ECE8E1 / #A3A29C / #313531 | text / secondary text / hairlines |
| accent (+ wash) | #2E5E4E (#E2EDE7) | #7FB59E (#233630) | primary action, today, selection, mastery |
| why (+ wash) | #7E5310 (#FBF0DA) | #E0B26A (#3A2F1C) | "Why?" dots and notes only |
| miss (+ wash) | #A23E2D (#F8E4DF) | #E58B78 (#3D2420) | wrong answer, falling behind, day over limit |
| stats / chem / lit / span | green / blue / plum / amber, each with a wash | lighter in dark | course color on events and chips |

Each course color is used as text on its own wash. Never put white text on a course color.

## Type
- **Newsreader** (variable) for headings, the question text and answer values. **Geist** (variable) for everything else. Both are self-hosted through Fontsource.
- Weights 400 and 500 only. Sentence case everywhere. Numbers use `tabular-nums`.
- **Banned:** handwriting fonts and monospace used for decoration. Ryan rejected both in round 2.

## Texture
- **Paper grain:** a fixed SVG noise layer over the whole app (`body::after`), at opacity 0.13 in light and 0.08 in dark. It never sits on top of text in a way that hurts contrast.
- **Hatching** (`.hatch`, 135° lines 7px apart) marks time you cannot use: school hours, and days the student marked busy. Hatching always means unavailable time, never decoration.

## Components
- **Week grid** (Google Calendar):
  - a 56px hour gutter, an hour grid from 2 to 10 PM at 68px per hour, and a block height equal to the session length
  - each day header shows the weekday, the date (today in an accent circle) and a 4px load bar, which turns miss-red over the 100-minute daily limit
  - deadlines sit as chips in an all-day row
  - events are rounded 6px course-wash blocks with the title, plus the time when the block is 36px or taller
- **Why:** a 7px amber dot on every changed block. Clicking it opens one popover ("Why here?" plus one sentence). There is never a permanent row of notes.
- **"Did you mean?" bar:** the one glass element (blur 18px over 74% surface), which falls back to solid when the device asks for reduced transparency. It holds the typed text, the plain-words reading of it, and "Pick dates" / "Squeeze my week". The days it would block get a dashed accent outline on the grid.
- **Practice:**
  - the question card follows Bluebook: a number box, a "Mark for review" bookmark, an ABC button for crossing out choices, and 4 choices with circled letters
  - confidence is just **Not sure / Sure**
  - the feedback column (the mistake, the number line showing how far off the answer was, the mastery change and the next review) appears only after Check. No diagram before the student answers.
- **Cards:** 16px radius, 1px line border, never one card inside another. Floating things (popover, glass bar) use a soft two-layer shadow instead of a border.
- **Icons:** lucide at 16–18px with a 1.75 stroke, colored like their text.
- **Illustration:** isometric line drawings in Hairline's style (one ink stroke weight, the page color as fill, one accent stroke). Ryan liked the one on setup. Use them for empty and onboarding moments only, never on working screens.

## Motion
- Blocks slide to their new place during the squeeze (500ms, `cubic-bezier(.2,0,0,1)`, with a fade instead when the device asks for reduced motion). The real squeeze moment uses GSAP and stays the only big animation.
- Hover and press: color changes only. Nothing loops.

## Not yet decided
- Phone layout (the week view drops to 3 days?).
- The shadcn/ui swap-in for buttons, inputs and popovers: it has to keep these tokens.
