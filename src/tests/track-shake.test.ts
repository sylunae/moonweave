import { expect, it } from 'vitest'
import { normalizeChart } from '@/features/chart/types'
import { normalizeEffects, scrollSpeedMap } from '@/features/chart/effects/scrollSpeed'
import { shakeAt, shakeDurations, shakeOffset, trackShakes, type TrackShake } from '@/features/chart/effects/trackShake'
import { createChartPackage, readChartPackage } from '@/features/chart/chartPackage'
import { shiftChartOffset } from '@/features/chart/editHistory'
import { retimeInitialBpm } from '@/features/chart/tempoMap'
import { copyChartSelection, mapChartSelection } from '@/features/chart/chartClipboard'

const kick: TrackShake = { id: 'kick', type: 'trackShake', time: 1000, preset: 'kick', strength: 75 }
const speed = { id: 'speed', type: 'scrollSpeed', time: 1000, transition: 'linear', endTime: 2000, multiplier: 2 } as const

it('preserves shakes alongside speed changes and keeps overlap validation separate', async () => {
  const inside = { ...kick, id: 'next', time: 1250 }
  const chart = normalizeChart({ bpm: 120, effects: [kick, speed, inside] })
  const restored = normalizeChart((await readChartPackage(await createChartPackage(chart, {}))).chart)
  expect(restored.effects).toEqual([kick, speed, inside])
  expect(scrollSpeedMap(restored.effects).speedAt(1500)).toBe(1.5)
  expect(normalizeEffects([...restored.effects, { ...speed, id: 'overlap', time: 1500 }])).toEqual(restored.effects)
  expect(trackShakes(shiftChartOffset(restored, 100).effects)[0].time).toBe(1100)
  expect(trackShakes(retimeInitialBpm(restored, 60).effects)[0].time).toBe(2000)
  const clipboard = copyChartSelection('a', chart, [], [kick], undefined, 4)
  const pasted = mapChartSelection(clipboard, 'b', normalizeChart({ bpm: 60 }), 3000, 4)
  expect(pasted?.effects).toEqual([{ ...kick, id: expect.any(String), time: 3000 }])
  expect(pasted?.effects[0].id).not.toBe(kick.id)
})

it('drops duplicate, out of range and malformed impulses', () => {
  expect(normalizeEffects([kick, { ...kick, id: 'duplicate' }, { ...kick, time: 2000 }])).toEqual([kick])
  for (const strength of [NaN, Infinity, 0, -1, 101, 0.5, '50']) expect(normalizeEffects([{ ...kick, strength }])).toEqual([])
  for (const preset of ['missing', '__proto__', 1]) expect(normalizeEffects([{ ...kick, preset }])).toEqual([])
})

it('samples single, bounded impulses with repeatable seeks and no accumulated drift', () => {
  const events = [kick, { ...kick, id: 'sway', time: 1040, preset: 'sway' as const }]
  expect(shakeAt(events, 999)).toBeUndefined()
  expect(shakeAt(events, 1000)).toEqual({ x: 0, y: 13.5 })
  expect(shakeAt(events, 1040)).toEqual({ x: 13.5, y: 0 })
  expect(shakeAt(events, 1500)).toBeUndefined()
  expect(shakeAt(events, 1000)).toEqual({ x: 0, y: 13.5 })
  for (const preset of Object.keys(shakeDurations) as TrackShake['preset'][]) {
    expect(shakeOffset(preset, 100, shakeDurations[preset])).toBeUndefined()
    for (let t = 0; t < shakeDurations[preset]; t++) {
      const { x, y } = shakeOffset(preset, 100, t)!
      expect(Math.max(Math.abs(x), Math.abs(y))).toBeLessThanOrEqual(18)
    }
  }
})
