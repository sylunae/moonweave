import { judgmentUnits, type Judgment } from './scoring'

export const binMs = 20
export const timingLimit = 180

export function createResult(duration: number) {
  const step = Math.max(1000, Math.ceil(duration / 40000) * 1000)
  return {
    step, duration,
    segments: Array.from({ length: Math.max(1, Math.ceil(duration / step)) }, () => ({ units: 0, count: 0, misses: 0 })),
    counts: { Perfect: 0, Good: 0, Miss: 0 },
    maxCombo: 0,
    bins: Array<number>(2 * timingLimit / binMs + 1).fill(0),
    fast: 0, slow: 0, samples: 0, mean: 0, squaredDeviation: 0,
  }
}

export type PlayResult = ReturnType<typeof createResult>

export function recordJudgment(run: PlayResult, time: number, result: Judgment, combo: number, offset?: number) {
  const index = Math.max(0, Math.min(run.segments.length - 1, Math.floor(time / run.step)))
  const segment = run.segments[index]
  segment.count++
  segment.units += judgmentUnits(result)
  if (result === 'Miss') segment.misses++
  run.counts[result]++
  run.maxCombo = Math.max(run.maxCombo, combo)

  // Only physical hits have timing samples. Hold ticks and timeouts have no input offset.
  if (offset === undefined || result === 'Miss') return
  if (offset < 0) run.fast++
  if (offset > 0) run.slow++
  const bucket = Math.round((offset + timingLimit) / binMs)
  run.bins[Math.max(0, Math.min(run.bins.length - 1, bucket))]++
  const delta = offset - run.mean
  run.mean += delta / ++run.samples
  run.squaredDeviation += delta * (offset - run.mean)
}
