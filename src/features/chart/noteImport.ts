import { isChartPackageFile, readChartPackageMetadata } from './chartPackage'
import { totalNotes } from './chartTracks'
import { normalizeChart, type Chart, type ChartNote } from './types'

export const noteJsonLimit = 8 * 1024 * 1024
export const notePackageLimit = 128 * 1024 * 1024

export async function readNoteSource(file: File): Promise<Chart> {
  const packaged = isChartPackageFile(file.name)
  if (file.size > (packaged ? notePackageLimit : noteJsonLimit)) throw new RangeError('file size')
  const input = packaged
    ? await readChartPackageMetadata(new Uint8Array(await file.arrayBuffer()), noteJsonLimit)
    : JSON.parse(await file.text()) as unknown
  if (!input || typeof input !== 'object') throw new Error('chart')
  const raw = input as Partial<Chart> & { format?: unknown }
  if (raw.format !== undefined || (raw.version !== undefined && raw.version !== 1) || !Array.isArray(raw.notes)) throw new Error('chart')
  const chart = normalizeChart(raw)
  let count = raw.notes.length
  for (const track of Object.values(raw.tracks ?? {})) {
    const notes = track?.notes
    if (!Array.isArray(notes)) throw new Error('notes')
    count += notes.length
  }
  if (totalNotes(chart) !== count) throw new Error('notes')
  return chart
}

export function noteImportIssue(notes: ChartNote[], duration: number) {
  const ids = new Set<string>()
  for (const note of notes) {
    if (!note.id || ids.has(note.id)) return 'duplicate'
    if (note.time < 0 || note.time >= duration || (note.endTime ?? note.time) > duration) return 'duration'
    ids.add(note.id)
  }
  return null
}
