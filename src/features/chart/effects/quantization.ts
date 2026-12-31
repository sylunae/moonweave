import { beatAtTime, type TempoSource } from '../tempoMap'
import type { ChartNote } from '../types'
import { beatTolerance, uniqueBeats } from './positionRefresh'

export const modes = ['fixed', 'rhythm', 'manual'] as const
export const sources = ['taps', 'heads', 'tails', 'includeVisual'] as const
export type Filters = Record<typeof sources[number], boolean>
export const defaultFilters: Filters = { taps: true, heads: true, tails: false, includeVisual: false }

export function extractBeats(notes: ChartNote[], tempo: TempoSource, filters: Filters) {
  const beats: number[] = []
  for (const note of notes) {
    if (note.disabled || (note.visualOnly && !filters.includeVisual)) continue
    if (note.kind === 'hold' ? filters.heads : filters.taps) beats.push(beatAtTime(tempo, note.time))
    if (note.kind === 'hold' && filters.tails && note.endTime !== undefined) beats.push(beatAtTime(tempo, note.endTime))
  }
  return uniqueBeats(beats)
}

interface RefreshOptions {
  start: number
  end: number
  mode: typeof modes[number]
  step: number
  custom: number[]
  rhythm: number[]
  judgments: number[]
}

export function generateRefresh({ start, end, mode, step, custom, rhythm, judgments }: RefreshOptions) {
  if (!Number.isFinite(start) || !Number.isFinite(end)) return { error: 'invalidNumber' } as const
  if (end - start <= beatTolerance) return { error: 'refreshOrder' } as const
  const inside = (at: number) => at >= start - beatTolerance && at <= end + beatTolerance
  const points = [start, end, ...judgments.filter(inside)]
  if (mode === 'fixed') {
    if (!Number.isFinite(step) || step <= 0) return { error: 'invalidNumber' } as const
    const count = Math.ceil((end - start) / step)
    if (count > 65536 || step <= beatTolerance) return { error: 'refreshLimit' } as const
    for (let i = 1; i < count; i++) points.push(start + i * step)
  } else if (mode === 'rhythm') {
    for (const at of rhythm) if (inside(at)) points.push(at)
  } else {
    if (!custom.every(Number.isFinite)) return { error: 'invalidNumber' } as const
    if (!custom.every(inside)) return { error: 'refreshOutside' } as const
    for (const at of custom) points.push(at)
  }
  return { points: uniqueBeats(points.map(at => Math.abs(at - end) <= beatTolerance ? end
    : Math.abs(at - start) <= beatTolerance ? start : at)) }
}
