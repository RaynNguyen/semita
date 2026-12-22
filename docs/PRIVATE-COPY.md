# Use Semita for your own classes

Back to the [README](../README.md).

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

## Connect your accounts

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
