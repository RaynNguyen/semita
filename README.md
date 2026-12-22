# Semita (local mockups)

Clickable mockups of Semita, a study planner for the ForgeHacks December 2026 AI + Education track. The student data is fictional ("Linh", week of Jan 11 2027) and the course content comes from OpenStax, which is openly licensed. Local only: no remote, no deploy.

Run `npm install`, then `npm run dev`. The Plan screen runs on the real planner engine (`src/engine/`); the other screens still use fixed demo data. Screens: `#today`, `#plan` (press "I'm busy…", then "Squeeze my week"), `#practice` (pick an answer, then Check) and `#setup`.

## Prior art
- **Calendar grid:** hand-built, not FullCalendar or Schedule-X. The squeeze animation needs full control over every block's position and size. Revisit this when the real build starts.
- **Stack:** React, Tailwind 4, Fontsource (Newsreader and Geist), lucide icons. shadcn/ui comes in with the real build.
