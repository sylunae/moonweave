export const PULSE_MS = 1200 // 100 BPM, one accented note per two beats
export const FIRST_MS = 1800 // one unscored accent at 600
export const ROUND_SIZE = 3
export const ROUND_COUNT = 2
export const TOTAL = ROUND_SIZE * ROUND_COUNT

export const END_MS = FIRST_MS + (TOTAL - 1) * PULSE_MS + 560

// Match by the unshifted audio beat to retain the full ±500 ms range, even
// when a player changes output devices. Store only the error from the guide.
export function recordTap(taps: Map<number, number>, timeMs: number, baseMs: number) {
  const index = Math.round((timeMs - FIRST_MS) / PULSE_MS)
  const raw = timeMs - FIRST_MS - index * PULSE_MS
  const delta = raw - baseMs
  const status = index < 0 ? 'warmup' : index >= TOTAL || Math.abs(raw) > 540 ? 'outside'
    : taps.has(index) ? 'repeat' : 'hit'
  if (status === 'hit') taps.set(index, delta)
  return { status, delta: Math.round(delta), count: taps.size }
}

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

export function analyzeTaps(taps: Map<number, number>, baseMs: number) {
  const all = [...taps.values()]
  const center = all.length ? median(all) : 0
  const deviation = all.length ? median(all.map(value => Math.abs(value - center))) : 0
  const limit = Math.max(35, Math.min(100, deviation * 3))
  const kept = [...taps].filter(([, value]) => Math.abs(value - center) <= limit)
  const rounds = Array.from({ length: ROUND_COUNT }, (_, round) => {
    const values = kept.filter(([i]) => Math.floor(i / ROUND_SIZE) === round).map(([, value]) => value)
    return values.length >= 2 ? Math.round(median(values)) : null
  })
  const valid = rounds.filter(value => value !== null)
  const estimate = baseMs + (kept.length ? Math.round(median(kept.map(([, value]) => value))) : 0)
  const stable = kept.length >= TOTAL - 1 && valid.length === ROUND_COUNT && deviation <= 45
    && Math.max(...valid) - Math.min(...valid) <= 65 && Math.abs(estimate) <= 500
  return { rounds, baseMs, count: kept.length, offset: stable ? estimate : null, deviation: Math.round(deviation) }
}
