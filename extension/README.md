# Semita for Schoology and PowerSchool

A Chrome extension that reads a student's own courses, grades, grade history, assignments, scores, absences, tardies, course links and class periods, and their teachers' names, emails and rooms, while they are signed in, and hands them to their Semita tab.

**Ask your school first.** This is a student hackathon project, not a product, and it is not in the Chrome Web Store. PowerSchool's terms, which also cover Schoology, do not allow automated data collection without written permission. Semita is not affiliated with PowerSchool or Schoology.

## Try it
1. Open `chrome://extensions`, turn on Developer mode, press Load unpacked and choose this folder. Without the repo, download it from Courses & accounts in Semita.
2. Open your PowerSchool page and sign in. Press the Semita button in the toolbar, then Connect this site. Do the same in Schoology.
3. Open Semita on the same computer, sign in, and go to Courses & accounts. Check what was found and press Add to my week.

After that it reads again when you visit either site, at most every 30 minutes.

## How it works
- `read.js` runs only on the sites the student connected. It asks for pages with the login already in the browser, half a second apart. It never touches a password field.
- `parse.js` turns those pages into plain records.
- The student's name there is kept only in this browser, so Semita can ask "Is this you?" before it adds anything. It is never saved online.
- `background.js` answers one website, semita.ryanguyen.com. It sends nothing online. Semita checks what it gets and saves it with the student's week.
- Disconnect in Semita deletes what was read, here and online, and gives back access to the sites. Courses and due dates you already added stay in your week. The pop-up's Disconnect does this computer only. Signing out of Semita also clears this computer.

## Limits
- An unpacked extension does not update itself. Download it again and press the reload arrow in `chrome://extensions`.
- Tested on made-up school sites, and the reading code on one real school's Schoology and PowerSchool. The installed extension has been used by one student, on one login.
- Past years' grades are read only if the school shows them on its Grade History page. Report cards are not read.
- Schools can change these pages. Then Semita says what it could not read and keeps the last good copy.
- A parent login with several children has not been tested.
- Course materials are read once a day, up to 25 pages a visit.

Test: `npm run build`, then `node e2e/school.mjs`, `school-more.mjs`, `school-contract.mjs`, `odd-school.mjs`, `door-knock.mjs` and `reader-pace.mjs`.
