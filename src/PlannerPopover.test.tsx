import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test, vi } from 'vitest'
import { setCourses } from './data'
import { PlannerPopover } from './PlannerPopover'
import { linkTo, topicOfSkill } from './topics'

const mode = vi.hoisted(() => ({ account: true }))
vi.mock('./mode', () => ({ ME: null, get ACCOUNT() { return mode.account }, REAL: true, SIGN_IN: true }))

const draft = () => renderToStaticMarkup(<PlannerPopover slot={{ day: 0, start: 960, dur: 30 }} blocked={[]} place="" onSave={() => undefined} onClose={() => {}} />)

test('a new session with no courses asks for one instead of showing an empty list', () => {
  setCourses([])
  expect(draft()).toContain('href="#connections"')
  expect(draft()).not.toMatch(/<select|<input|Save/)
  setCourses([{ id: 'c1', name: 'Ceramics' }])
  expect(draft()).toContain('Ceramics</option>')
})

const session = (more: { topic?: string; skill?: string }) => renderToStaticMarkup(<PlannerPopover session={{ title: 'Review', course: 'stats', ...more }} slot={{ day: 0, start: 960, dur: 30 }} blocked={[]} place="" onSave={() => undefined} onClose={() => {}} />)
const videos = (topic: string) => `href="${linkTo(topic)}"`

test('a session that has only a skill still leads to its videos, in an account', () => {
  const skill = 'Collecting data'
  expect(session({ skill })).toContain(videos(topicOfSkill(skill)!))
  expect(session({ skill, topic: 'Chemistry 6.4' })).toContain(videos('Chemistry 6.4'))
  expect(session({ skill: 'Quilting' })).not.toContain('Open the videos')
  mode.account = false
  expect(session({ skill })).not.toContain('Open the videos')
  mode.account = true
})
