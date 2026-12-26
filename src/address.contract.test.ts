import { expect, test } from 'vitest'
import background from '../extension/background.js?raw'
import manifestText from '../extension/manifest.json?raw'
import popup from '../extension/popup.html?raw'
import readme from '../extension/README.md?raw'
import vite from '../vite.config.ts?raw'
import wrangler from '../wrangler.jsonc?raw'
import { EXTENSION } from './extension'
import privacy from './Privacy.tsx?raw'
import page from './SchoolPage.tsx?raw'

// The site's address and the extension's id are written in several files. If one differs, the extension never answers and nothing on screen says why.
const manifest = JSON.parse(manifestText), deploy = JSON.parse(wrangler)

test('the site has one address everywhere', () => {
  const host = deploy.routes[0].pattern
  expect(manifest.externally_connectable.matches).toEqual([`https://${host}/*`])
  expect(/sender\.origin !== '([^']+)'/.exec(background)?.[1]).toBe(`https://${host}`)
  expect(new URL(/href="(https:[^"]+)"/.exec(popup)![1]).origin).toBe(`https://${host}`)
  expect(deploy).toMatchObject({ name: 'semita', workers_dev: false, preview_urls: false, assets: { directory: './dist' }, routes: [{ custom_domain: true }] })
  expect(deploy.routes).toHaveLength(1)
})

test('the id the page asks for is the one the manifest’s key gives', async () => {
  const key = Uint8Array.from(atob(manifest.key), (c) => c.charCodeAt(0))
  const hex = [...new Uint8Array(await crypto.subtle.digest('SHA-256', key))].slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('')
  expect([...hex].map((d) => 'abcdefghijklmnop'[parseInt(d, 16)]).join('')).toBe(EXTENSION)
})

test('the extension asks for nothing more than before, says what it reads, and the download link names the built file', () => {
  expect(manifest).toMatchObject({ manifest_version: 3, minimum_chrome_version: '120' })
  // A new permission is shown to students when they install, so it has to be decided, not slipped in.
  expect(manifest.permissions).toEqual(['storage', 'scripting', 'activeTab'])
  expect(manifest.optional_host_permissions).toEqual(['https://*/*'])
  expect([manifest.host_permissions, manifest.content_scripts]).toEqual([undefined, undefined])
  // A student agrees to these three texts, so each names everything parse.js reads.
  for (const text of [privacy, popup, readme]) {
    const told = /reads? (?:your|a student's) own [^.]+/.exec(text)?.[0]
    for (const item of ['courses', 'grades', 'grade history', 'scores', 'absences', 'tardies', 'teachers', /due dates|assignments/]) expect(told).toMatch(item)
  }
  expect(/href="\/([^"]+\.zip)"/.exec(page)?.[1]).toBe(/fileName: '([^']+)'/.exec(vite)?.[1])
})
