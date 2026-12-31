/** Sorted, disjoint windows of zero-based beats. Outside each window motion is continuous. */
export type RefreshSchedule = number[][]
export const beatTolerance = 1e-9

export function uniqueBeats(points: number[]) {
  const result: number[] = []
  for (const point of points.filter(Number.isFinite).sort((a, b) => a - b)) {
    if (!result.length || point - result[result.length - 1] > beatTolerance) result.push(point)
  }
  return result
}

export function normalizeRefresh(input: unknown): RefreshSchedule {
  if (!Array.isArray(input)) return []
  const windows = input.filter(Array.isArray).map(uniqueBeats).filter(points => points.length)
    .sort((a, b) => a[0] - b[0])
  const result: RefreshSchedule = []
  for (const points of windows) {
    if (!result.length || points[0] > result.at(-1)!.at(-1)!) result.push(points)
  }
  return result
}

// Replace only the covered beats. Keep the surrounding parts of an existing window.
export function insertWindow(schedule: RefreshSchedule, points: number[]) {
  let joined = points
  const kept: RefreshSchedule = []
  for (const window of schedule) {
    const start = joined[0] - beatTolerance, end = joined.at(-1)! + beatTolerance
    if (window.at(-1)! < start || window[0] > end) kept.push(window)
    else joined = [...window.filter(at => at < start), ...joined, ...window.filter(at => at > end)]
  }
  return [...kept, joined].sort((a, b) => a[0] - b[0])
}

export function refreshBeat(schedule: RefreshSchedule | undefined, beat: number) {
  if (!schedule?.length) return beat
  let lo = 0, hi = schedule.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (schedule[mid][0] <= beat + beatTolerance) lo = mid + 1
    else hi = mid
  }
  const points = schedule[lo - 1]
  if (!points || beat >= points[points.length - 1] - beatTolerance) return beat
  lo = 0
  hi = points.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (points[mid] <= beat + beatTolerance) lo = mid + 1
    else hi = mid
  }
  return points[lo - 1]
}
