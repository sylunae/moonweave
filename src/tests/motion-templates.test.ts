import { expect, it } from 'vitest'
import { beatText, parseBeatInput } from '@/features/chart/beatInput'
import { copyChartSelection, mapChartSelection } from '@/features/chart/chartClipboard'
import { createChartPackage, readChartPackage } from '@/features/chart/chartPackage'
import { rewindTemplate } from '@/features/chart/effects/motionTemplates'
import { scrollSpeedMap } from '@/features/chart/effects/scrollSpeed'
import { normalizeChart, type ChartNote } from '@/features/chart/types'
import { groupNoteMotion, MotionGeometry } from '@/features/playtest/noteMotion'
import type { VisualNote } from '@/features/playtest/speedGeometry'

const range = { first: 491, last: 507 }
it('displays recurring grid beats as editable fractions and keeps short decimals', () => {
  expect(beatText(506.666666667)).toBe('506 2/3')
  expect(beatText(269.49999999999994)).toBe('269.5')
  expect(beatText(506.66667)).toBe('506.66667')
  for (const beat of [506 + 2 / 3, -2 - 1 / 3, 1 / 7, 0.125]) {
    expect(parseBeatInput(beatText(beat))).toBe(beat)
  }
  expect(parseBeatInput('506 + 2/3')).toBe(506 + 2 / 3)
  expect(Number.isFinite(parseBeatInput('2/0'))).toBe(false)
})

it('starts at the selected end and turns one beat before the first head for a two-beat return', () => {
  const result = rewindTemplate.generate({ rewindStart: '265', rewindTurn: '267', syncBeat: '269',
    sourceBeat: '278', reverseCurve: 'easeOut', returnCurve: 'easeIn' }, { first: 269, last: 278 })
  if ('error' in result) throw new Error(result.error)
  expect(result.keys.visualBeat?.map(key => [key.at + 1, key.value + 1])).toEqual([[265, 278], [267, 268], [269, 269]])
})
const defaults = Object.fromEntries(rewindTemplate.fields(range).map(field =>
  [field.name, 'options' in field ? field.options[0] : String(field.initial)]))
function generate(params = defaults) {
  const result = rewindTemplate.generate(params, range)
  if ('error' in result) throw new Error(result.error)
  return { speed: 1, keys: result.keys }
}
const time = (beat: number) => (beat - 1) * 500
const notes: ChartNote[] = [
  { id: 'a', kind: 'note', time: time(491), lane: 0 },
  { id: 'b', kind: 'hold', time: time(506), endTime: time(507), lane: 1 },
]
const chart = normalizeChart({ bpm: 120, duration: 300000, notes: notes.map(note => ({ ...note, animation: generate() })) })

it.each(['easeIn', 'cubicIn'])('rewinds the selection, turns at rest and rejoins at unit speed with %s', returnCurve => {
  const animation = generate({ ...defaults, returnCurve })
  const group = new MotionGeometry(animation, notes, scrollSpeedMap([]), chart)
  function distance(beat: number) {
    const hits: VisualNote[] = []
    const now = time(beat)
    group.append(hits, now, beat - 1, 1000, now, -Infinity, Infinity)
    const [head, hold] = hits
    expect(hold.endTime! - head.head!).toBeCloseTo(time(507) - time(491))
    expect(hold.shift).toBe(head.shift)
    return (head.head! + head.shift! - now) / 500
  }
  expect(distance(474)).toBeCloseTo(17)
  expect(distance(475)).toBeCloseTo(-16)
  expect(distance(481)).toBeGreaterThan(distance(475))
  expect(distance(487)).toBeCloseTo(returnCurve === 'easeIn' ? 2 : 4 / 3)
  const h = 0.0001
  expect((distance(487) - distance(487 - h)) / h).toBeCloseTo(0, 4)
  expect((distance(487 + h) - distance(487)) / h).toBeCloseTo(0, 4)
  expect(distance(491 - h) / h).toBeCloseTo(1, 4)
  expect(distance(491)).toBe(0)
  expect(distance(492)).toBe(-1)
})

it('preserves visual keys through packages, shifts both axes on paste and separates distinct clocks', async () => {
  const imported = normalizeChart((await readChartPackage(await createChartPackage(chart, {}))).chart)
  expect(imported.notes[0].animation).toEqual(generate())
  const copied = copyChartSelection('a', imported, imported.notes, [], undefined, 4)
  for (const id of ['a', 'b']) {
    const pasted = mapChartSelection(copied, id, imported, time(495), 4)!
    expect(pasted.notes[0].animation?.keys.visualBeat?.[0]).toEqual({ at: 478, value: 510, curve: 'easeOut' })
    expect([...groupNoteMotion([...imported.notes, ...pasted.notes])]).toHaveLength(2)
  }
})
