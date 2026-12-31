import { expect, it } from 'vitest'
import { defaultPreferences, normalizePreferences } from '@/app/preferences'
import { analyzeTaps, FIRST_MS, PULSE_MS, recordTap, TOTAL } from '@/features/playtest/calibration'

it('keeps global offset independent from chart data and normalizes stored settings', () => {
  expect(defaultPreferences.playOffsetMs).toBe(0)
  for (const [value, expected] of [[120.7, 121], [-555, -500], [800, 500], [NaN, 0], [Infinity, 0]]) {
    expect(normalizePreferences({ playOffsetMs: value }).playOffsetMs).toBe(expected)
  }
})

it.each([-430, -90, 0, 200, 455])('calibrates to %i ms despite warmup, duplicate taps and an outlier', offset => {
  const taps = new Map<number, number>()
  const base = 75
  expect(recordTap(taps, FIRST_MS - PULSE_MS, base).status).toBe('warmup')
  for (let i = 0; i < TOTAL; i++) {
    const target = FIRST_MS + i * PULSE_MS
    recordTap(taps, target + (i === 2 ? (offset <= 0 ? 412 : -321) : offset + [0, -6, 5, -4, 4, 0][i]), base)
    recordTap(taps, target + offset + 40, base)
  }
  expect(taps.size).toBe(TOTAL)
  expect(analyzeTaps(taps, base)).toMatchObject({ offset, count: TOTAL - 1 })
})

it('reports each press relative to the current guide, counting one hit per beat', () => {
  const taps = new Map<number, number>()
  expect(recordTap(taps, FIRST_MS + 215, 200)).toEqual({ status: 'hit', delta: 15, count: 1 })
  expect(recordTap(taps, FIRST_MS + 291, 200)).toEqual({ status: 'repeat', delta: 91, count: 1 })
  expect(recordTap(taps, FIRST_MS + PULSE_MS + 180, 200)).toEqual({ status: 'hit', delta: -20, count: 2 })
  expect(recordTap(taps, FIRST_MS + PULSE_MS * 1.5, 200).status).toBe('outside')
})

it('leaves settings unchanged for sparse, unstable or inconsistent rounds', () => {
  for (const samples of [[], [1, 4, 3, 5], [-94, 105, -94, 105, -94, 105], [0, 0, 0, 80, 80, 80]]) {
    expect(analyzeTaps(new Map(samples.entries()), 100).offset).toBeNull()
  }
})
