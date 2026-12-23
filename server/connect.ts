import { execFile } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import type { IncomingMessage } from 'node:http'
import { promisify } from 'node:util'
import type { Plugin } from 'vite'

// The student's private calendar links. Anyone with a link can read the calendar, so it is kept out of the
// project folder, the browser and every export, and is only ever sent to the site it came from.
const file = () => process.env.SEMITA_CONNECTIONS ?? join(homedir(), '.config/semita/connections.json')
export const read = (): Record<string, string> => {
  try { return JSON.parse(readFileSync(file(), 'utf8')) } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return {}
    throw e
  }
}
export const write = (links: Record<string, string>) => {
  mkdirSync(dirname(file()), { recursive: true, mode: 0o700 })
  writeFileSync(file(), JSON.stringify(links), { mode: 0o600 })
}

const sites: Record<string, { name: string; ok: (u: URL) => boolean }> = {
  google: { name: 'Google Calendar', ok: (u) => u.hostname === 'calendar.google.com' && u.pathname.startsWith('/calendar/ical/') },
}
const MAX = 10_000_000

export function checkLink(kind: string, text: string) {
  const url = URL.parse(text.trim().replace(/^(webcal|http):/i, 'https:'))
  if (!url || url.protocol !== 'https:' || url.port || url.username || !sites[kind].ok(url)) throw new Error(`That is not a private link from ${sites[kind].name}.`)
  return url
}

export async function fetchCalendar(kind: string, link: string, get: typeof fetch = fetch) {
  const { name } = sites[kind]
  let url = checkLink(kind, link)
  for (let hop = 0; hop < 4; hop++) {
    const res = await get(url, { redirect: 'manual', signal: AbortSignal.timeout(20_000) }).catch(() => { throw new Error(`${name} could not be reached.`) })
    const next = res.headers.get('location')
    if (res.status >= 300 && res.status < 400 && next) { url = checkLink(kind, new URL(next, url).href); continue }
    if (!res.ok) throw new Error(`${name} refused the link (${res.status}). Copy a new one.`)
    let size = 0
    const parts: Uint8Array[] = []
    for await (const part of res.body ?? []) {
      if ((size += part.length) > MAX) throw new Error('That calendar is too large.')
      parts.push(part)
    }
    const text = Buffer.concat(parts).toString('utf8')
    if (!/^\uFEFF?\s*BEGIN:VCALENDAR/i.test(text)) throw new Error(`${name} did not send a calendar. Copy the link again.`)
    return text
  }
  throw new Error(`${name} could not be reached.`)
}

// The student's own school tools: a command to run and the file it writes. Listed in private/tools.json, never in a request.
type Tool = { run: [string, ...string[]]; cwd: string; file: string }
export const tools = (): Record<string, Tool> => {
  try { return JSON.parse(readFileSync(process.env.SEMITA_TOOLS ?? 'private/tools.json', 'utf8')) } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return {}
    throw e
  }
}
const running: Record<string, Promise<unknown>> = {} // two tabs share one run
export async function runTool(kind: string, { run: [command, ...args], cwd }: Tool) {
  // The tool's own message stays out: it can hold a private link.
  await (running[kind] ??= promisify(execFile)(command, args, { cwd, timeout: 120_000, maxBuffer: MAX }).finally(() => { delete running[kind] }))
    .catch(() => { throw new Error('The update did not finish. This is the last saved copy.') })
}

async function body(req: IncomingMessage) {
  let text = ''
  for await (const part of req) if ((text += part).length > 4000) throw new Error('That is too long for a link.')
  return text
}

/** GET /connect lists what is connected. /connect/google: GET fetches, POST saves a link that works, DELETE forgets it. /connect/<tool>: GET reads its file, POST runs it first. */
export const connect: Plugin = {
  name: 'connect',
  configureServer(server) {
    server.middlewares.use('/connect', async (req, res) => {
      const send = (status: number, value: unknown) => {
        res.statusCode = status
        res.setHeader('content-type', 'application/json')
        res.setHeader('cache-control', 'no-store')
        res.end(JSON.stringify(value))
      }
      // The host check stops another site that renames itself to this address.
      if (req.headers['sec-fetch-site'] !== 'same-origin' || !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host ?? '')) return send(403, { error: 'Not allowed.' })
      try {
        const kind = req.url!.slice(1)
        if (!kind && req.method === 'DELETE') { write({}); return send(200, true) } // before reading, so a damaged list can be deleted
        const links = read(), tool = tools()
        if (!kind && req.method === 'GET') return send(200, [...Object.keys(tool), ...Object.keys(sites).filter((k) => links[k])])
        if (Object.hasOwn(tool, kind)) {
          if (req.method === 'POST') await runTool(kind, tool[kind])
          return send(200, { text: readFileSync(tool[kind].file, 'utf8') })
        }
        if (!Object.hasOwn(sites, kind)) return send(404, { error: 'Not found.' })
        if (req.method === 'DELETE') { const { [kind]: _, ...rest } = links; write(rest); return send(200, true) }
        const link = req.method === 'POST' ? await body(req) : links[kind]
        if (!link) return send(404, { error: 'Not connected.' })
        const text = await fetchCalendar(kind, link)
        if (req.method === 'POST') write({ ...read(), [kind]: link })
        send(200, { text })
      } catch (e) { send(502, { error: e instanceof Error ? e.message : String(e) }) }
    })
  },
}
