// The browser extension that reads Schoology and PowerSchool. On its own here so that signing out can reach it.
export const EXTENSION = 'debfmccmdainoellcgikihobjolcljmk'
type Runtime = { sendMessage(id: string, message: unknown, reply: (answer: unknown) => void): void; lastError?: unknown }
export const ask = (type: 'get' | 'forget') => new Promise<unknown>((done) => {
  const r = (globalThis as { chrome?: { runtime?: Runtime } }).chrome?.runtime
  if (!r?.sendMessage) return done(null) // no extension, or not Chrome
  const giveUp = setTimeout(() => done(null), 5000)
  try { r.sendMessage(EXTENSION, { type }, (answer) => { void r.lastError; clearTimeout(giveUp); done(answer ?? null) }) } catch { clearTimeout(giveUp); done(null) }
})
