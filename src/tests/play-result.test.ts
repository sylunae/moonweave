import { describe, expect, it } from 'vitest'
import { createResult, recordJudgment } from '@/features/playtest/result'
import { accuracyFromUnits } from '@/features/playtest/scoring'

describe('play results', () => {
  it('groups by scheduled time, including ticks and misses, and preserves silent gaps', () => {
    const run = createResult(4000)
    recordJudgment(run, 990, 'Good', 1, 100)
    recordJudgment(run, 100, 'Perfect', 2)
    recordJudgment(run, 1000, 'Miss', 0)
    recordJudgment(run, 4000, 'Miss', 0, -170)
    const first = run.segments[0]
    expect(accuracyFromUnits(first.units, first.count)).toBe(75)
    expect(run.segments.map(s => s.count)).toEqual([2, 1, 0, 1])
    expect(run.maxCombo).toBe(2)
    expect(run.samples).toBe(1)
    expect(run.counts).toEqual({ Perfect: 1, Good: 1, Miss: 2 })
    expect(createResult(4000).segments[0].count).toBe(0)
  })

  it('includes perfect hits, keeps zero neutral and covers relaxed timing limits', () => {
    const run = createResult(300000)
    for (const offset of [-180, 0, 180]) recordJudgment(run, 1000, offset ? 'Good' : 'Perfect', 1, offset)
    expect(run.segments.length).toBeLessThanOrEqual(40)
    expect(run).toMatchObject({ fast: 1, slow: 1, samples: 3, mean: 0, squaredDeviation: 64800 })
    expect(run.bins.filter(Boolean)).toEqual([1, 1, 1])
  })
})
