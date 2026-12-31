import { expect, it } from 'vitest'
import { extractBeats, generateRefresh, defaultFilters } from '@/features/chart/effects/quantization'
import { insertWindow, refreshBeat } from '@/features/chart/effects/positionRefresh'
import { motionPreset, type NoteAnimation } from '@/features/chart/effects/noteAnimation'
import { scrollSpeedMap } from '@/features/chart/effects/scrollSpeed'
import { createChartPackage, readChartPackage } from '@/features/chart/chartPackage'
import { packRefresh } from '@/features/chart/refreshStorage'
import { copyChartSelection, mapChartSelection } from '@/features/chart/chartClipboard'
import { DEFAULT_CHART, normalizeChart, type ChartNote } from '@/features/chart/types'
import { groupNoteMotion, MotionGeometry } from '@/features/playtest/noteMotion'
import type { VisualNote } from '@/features/playtest/speedGeometry'

const tap: ChartNote = { id: 'a', lane: 0, kind: 'note', time: 2000 }
const hold: ChartNote = { id: 'b', lane: 1, kind: 'hold', time: 2500, endTime: 3000 }
const params = { start: 3, end: 4, step: 1 / 3, custom: [], rhythm: [], judgments: [3.5, 4, 6] }

it('builds beat grids without drift and handles off-grid judgments and invalid input', () => {
  const options = { ...params, mode: 'fixed' as const }
  expect(generateRefresh(options).points).toEqual([3, 3 + 1/3, 3.5, 3 + 2/3, 4])
  expect(generateRefresh({ ...options, step: 0 }).error).toBeTruthy()
  expect(generateRefresh({ ...options, step: 1e-12 }).error).toBeTruthy()
  expect(generateRefresh({ ...params, mode: 'manual', custom: [3.5, 3.2, 3.2] }).points).toEqual([3, 3.2, 3.5, 4])
  expect(generateRefresh({ ...params, mode: 'manual', custom: [8] }).error).toBeTruthy()
})

it('extracts rhythm once per chord across BPM changes and filters visual and disabled notes', () => {
  const tempo = { ...DEFAULT_CHART, bpmChanges: [{ time: 2000, bpm: 60 }] }
  const notes = [tap, { ...tap, lane: 2 }, hold, { ...tap, time: 3000, disabled: true }, { ...tap, time: 3500, visualOnly: true }]
  const rhythm = extractBeats(notes, tempo, defaultFilters)
  expect(rhythm).toEqual([4, 4.5])
  expect(extractBeats(notes, tempo, { ...defaultFilters, heads: false, tails: true, includeVisual: true })).toEqual([4, 5, 5.5])
  expect(generateRefresh({ ...params, mode: 'rhythm', end: 6, rhythm, judgments: [] }).points).toEqual([3, 4, 4.5, 6])
})

it('seeks deterministically, leaves gaps continuous and replaces only covered points', () => {
  const schedule = insertWindow([[1, 2, 3, 4], [6, 7]], [1.5, 2.5])
  expect(schedule).toEqual([[1, 1.5, 2.5, 3, 4], [6, 7]])
  expect([6.5, 5, 4, 3.3, 2.5 - 1e-14, 1.4, 0].map(b => refreshBeat(schedule, b))).toEqual([6, 5, 4, 3, 2.5, 1, 0])
})

it('holds geometry over a rewind and a speed ramp while opacity stays live', () => {
  const global = scrollSpeedMap([{ type: 'scrollSpeed', id: 'r', transition: 'linear', time: 0, endTime: 3000, multiplier: 2 }])
  const animation: NoteAnimation = { speed: 1, refresh: [[1, 2, 3]], keys: {
    visualBeat: [{ at: 1, value: 5, curve: 'easeOut' }, { at: 3, value: 3, curve: 'linear' }],
    opacity: [{ at: 1, value: 100, curve: 'linear' }, { at: 3, value: 50, curve: 'linear' }],
    offset: [{ at: 1, value: 0, curve: 'linear' }, { at: 3, value: 10, curve: 'linear' }],
  } }
  for (const motion of [animation, { ...motionPreset('dive', 5), refresh: [[3, 4, 5]] }]) {
    const geometry = new MotionGeometry(motion, [hold], global, DEFAULT_CHART)
    function sample(beat: number) {
      const hits: VisualNote[] = []
      const p = global.positionAt(beat * 500)
      geometry.append(hits, beat * 500, beat, 1000, p, -Infinity, Infinity)
      const hit = hits[0]
      return { head: hit.head! + hit.shift! - p, tail: hit.endTime! + (hit.tailExtension ?? 0) + hit.shift! - p, opacity: hit.opacity }
    }
    const first = motion.refresh![0][0]
    expect(sample(first + 0.9).head).toBeCloseTo(sample(first).head)
    expect(sample(first + 0.9).tail).toBeCloseTo(sample(first).tail)
    expect(sample(first + 1).head).not.toBeCloseTo(sample(first).head)
    if (motion === animation) expect(sample(1.5).opacity).toBeLessThan(sample(1).opacity!)
    expect(sample(5).head).toBeCloseTo(100 * Number(motion === animation))
  }
})

it('stores one schedule for a large selection and restores active and inactive tracks', () => {
  const refresh = [Array.from({ length: 513 }, (_, index) => index / 8)]
  const notes = Array.from({ length: 1000 }, (_, index) => ({ ...tap, id: String(index), animation: { speed: 1, keys: {}, refresh } }))
  const chart = { ...DEFAULT_CHART, notes, tracks: { 2: { notes: [notes[0]], effects: [] } } }
  const json = JSON.stringify(packRefresh(chart))
  expect(JSON.parse(json).refreshSchedules).toEqual([refresh])
  expect(json.length).toBeLessThan(200000)
  const restored = normalizeChart(JSON.parse(json))
  expect(restored.notes[0].animation?.refresh).toBe(restored.notes[999].animation?.refresh)
  expect(restored.tracks?.[2].notes[0].animation?.refresh).toEqual(refresh)
  expect(restored).not.toHaveProperty('refreshSchedules')
})

it('shares normalized schedules, preserves them in packages and shifts pasted windows', async () => {
  const animation = { ...motionPreset('slow', 4), refresh: [[4, 2, 3, 2]] }
  const chart = normalizeChart({ notes: [tap, hold].map(note => ({ ...note, animation })) })
  const loaded = normalizeChart((await readChartPackage(await createChartPackage(chart, {}))).chart)
  expect(loaded.notes[0].animation?.refresh).toEqual([[2, 3, 4]])
  expect(loaded.notes[0].animation?.refresh).toBe(loaded.notes[1].animation?.refresh)
  const selection = copyChartSelection('a', loaded, loaded.notes, [], undefined, 4)
  for (const id of ['a', 'b']) {
    const pasted = mapChartSelection(selection, id, loaded, 3000, 4)!
    expect(pasted.notes[0].animation?.refresh).toEqual([[4, 5, 6]])
    expect([...groupNoteMotion([...loaded.notes, ...pasted.notes])]).toHaveLength(2)
  }
})
