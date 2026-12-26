import { card, title as heading, pageGrid, pageRows } from './ui'

const parts = [
  ['What is stored', 'Without signing in, your week stays in this browser. When you sign in, your courses, plan, deadlines, events, grades, notes and practice answers are also saved online, so you can open them on another device.'],
  ['Where', 'In a Supabase database in Singapore.'],
  ['Who can see it', 'Other students cannot. The person who runs Semita owns the database and can technically see what is in it.'],
  ['What Google gives', 'Signing in gives your name, email address, profile picture link and Google account number. Read from Google, for a daily plan, also reads the file you choose. Supabase also keeps sign-in records, which can include your IP address and browser.'],
  ['Schoology and PowerSchool', 'Only if you use the Semita browser extension. It reads your own courses, grades, grade history, assignments, scores, absences, tardies, course links and class periods, and your teachers’ names, emails and rooms, while you are signed in there. It never sees your password. Your name there stays in that browser, to ask “Is this you?”. The rest is kept there and saved with your week. Disconnect in Courses & accounts deletes what it read from both. Courses and due dates you already added stay in your week.'],
  ['Daily plans', 'Only when you paste one or ask Semita to read it from Google. Google lets Semita open only the file you choose, your browser reads it, and Semita does not keep your Google sign-in. Opening Daily plans with a saved Google link, or typing one in, loads Google’s sign-in and file picker scripts. Lines with dates at the top of the plan and the lines from your last class to its end, up to 9,000 characters, go to an open AI model at Cloudflare, which finds the homework and tests. Your browser uses your block from PowerSchool to pick your column and the lines written for your block, and Semita does not add the block to what the AI gets. Email addresses, links that start with http and names written like “Ms. Lee” are taken out first. Only one word after the title goes; other names in the plan stay. Semita does not keep the text, and Cloudflare says it does not store it or train on it. Your week keeps the lesson titles, the work found, the link and the column you chose. Semita also counts how many plans you read each day.'],
  ['YouTube', 'Video pictures load from YouTube’s image server. The player loads only when you play or preview a video.'],
  ['Deleting it', 'Open Settings and choose Delete account. Your login and saved week are removed, online and on that device. Another device you signed in on keeps its copy until you sign out there. Files you exported stay with you. Google remembers the files you chose for Semita until you remove Semita under third-party connections in your Google Account.'],
  ['Names that belong to others', 'College Board owns the AP trademark. Semita has no affiliation with College Board, Khan Academy, Schoology, PowerSchool, Google or the YouTube channels it lists.'],
]

export function Privacy() {
  return (
    <div role="region" aria-label="Privacy" tabIndex={0} className={`${pageGrid} px-8 pt-6 pb-8 phone:px-4 phone:pt-4 focus-visible:-outline-offset-2!`}>
      <div className={pageRows}>
      <h1 className={heading}>Privacy</h1>
      <div className={`${card} mt-6 divide-y divide-line px-6 phone:px-4`}>
        {parts.map(([title, text]) => <section key={title} className="py-5 phone:py-4"><h2 className="font-medium">{title}</h2><p className="mt-1 max-w-[80ch] text-sm">{text}</p></section>)}
      </div>
      </div>
    </div>
  )
}
