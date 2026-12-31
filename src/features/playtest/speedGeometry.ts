import { createEditorNoteIndex, visibleEditorNotes } from '../chart/editorTimeline'
import { scrollSpeedMap, type ChartEffect, type ScrollSpeedMap } from '../chart/effects/scrollSpeed'
import { beatLinesInRange, type TempoSource } from '../chart/tempoMap'
import type { ChartNote } from '../chart/types'

export interface VisualNote extends ChartNote {
  sourceId: string
  sourceTime: number
  sourceEndTime: number
  /** Signed motion indexes the full body range separately from the actual head. */
  head?: number
  /** Extra visual length only. Keep indexed bounds and chart timing immutable. */
  tailExtension?: number
  shift?: number
  sampleTime?: number
  opacity?: number
}

export function createSpeedBeatPositions(tempo: TempoSource, map: ScrollSpeedMap) {
  const positions: number[] = []
  for (const line of beatLinesInRange(tempo, 0, tempo.duration, 1)) {
    const position = map.positionAt(line.time)
    if (positions.at(-1) !== position) positions.push(position)
  }
  return positions
}

/** Build once per chart. A hold stays continuous across speed changes and stops. */
export function createSpeedGeometry(notes: ChartNote[], effects: ChartEffect[]) {
  const map = scrollSpeedMap(effects)
  const pieces: VisualNote[] = []
  for (const note of notes) {
    const end = note.endTime ?? note.time
    const time = map.positionAt(note.time), endTime = map.positionAt(end)
    // All speed multipliers are nonnegative, so the mapped endpoints cover the
    // entire body. Splitting it adds false caps (and white seams) at each cut.
    // A hold entirely inside a stop still needs a visible, zero-distance cap.
    pieces.push({ ...note, sourceId: note.id, sourceTime: note.time, sourceEndTime: end,
      time, endTime, kind: note.kind === 'hold' && endTime > time ? 'hold' : 'note' })
  }
  const index = createEditorNoteIndex(pieces)
  return { map, pieces, visible: (from: number, to: number, output?: VisualNote[]) => visibleEditorNotes(index, from, to, output) as VisualNote[] }
}
