import { useState } from 'react'
import type { Course } from './data'
import { addSchoolwork, readFiles, type SchoolFile } from './imports'
import { useStudy } from './state'

/** Files the student gave, and what they would add. Nothing is saved here. */
export function useImport() {
  const { deadlines, picks: saved } = useStudy()
  const [files, setFiles] = useState<SchoolFile[]>([])
  const [picks, setPicks] = useState<Record<string, Course>>({})
  const [problem, setProblem] = useState('')
  const found = readFiles(files)
  const result = addSchoolwork(found.items, deadlines, picks, saved)

  // A file with the same name replaces the earlier one.
  const keep = (next: SchoolFile[]) => setFiles((old) => [...old.filter((f) => !next.some((n) => n.name === f.name)), ...next])
  const read = async (load: () => Promise<SchoolFile[]>) => {
    setProblem('')
    try { keep(await load()) } catch (e) { setProblem(e instanceof Error ? e.message : String(e)) }
  }
  return {
    files, picks, rows: result.rows, deadlines: result.deadlines,
    errors: problem ? [problem, ...found.errors] : found.errors,
    pick: (text: string, course: Course | undefined) => setPicks(({ [text]: _, ...rest }) => (course ? { ...rest, [text]: course } : rest)),
    remove: (name: string) => setFiles(files.filter((f) => f.name !== name)),
    clear: () => { setFiles([]); setPicks({}); setProblem('') },
    add: (list: File[]) => read(() => Promise.all(list.map(async (f) => {
      if (f.size > 200_000) throw new Error(f.name + ' is larger than 200 KB.')
      return { name: f.name, text: await f.text().catch(() => { throw new Error(f.name + ' could not be read.') }) }
    }))),
    sample: () => read(() => Promise.all(['schoology.ics', 'powerschool.csv'].map(async (name) => {
      const res = await fetch('/samples/' + name)
      if (!res.ok) throw new Error('The sample files could not be opened.')
      return { name, text: await res.text() }
    }))),
  }
}
export type Import = ReturnType<typeof useImport>
