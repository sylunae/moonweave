import type { ChartEffect } from './scrollSpeed'

export const shakeDurations = { kick: 170, bounce: 255, sway: 205, rattle: 155 } as const
export type ShakePreset = keyof typeof shakeDurations
export interface TrackShake {
  id: string
  type: 'trackShake'
  time: number
  endTime?: undefined
  preset: ShakePreset
  strength: number
}

export function normalizeShake(value: Partial<TrackShake>): TrackShake | undefined {
  const { id, time, preset, strength } = value
  if (typeof id !== 'string' || !id || typeof time !== 'number' || !Number.isFinite(time) || time < 0 ||
    typeof preset !== 'string' || !Object.hasOwn(shakeDurations, preset) ||
    typeof strength !== 'number' || !Number.isInteger(strength) || strength < 1 || strength > 100) return
  return { id, time, type: 'trackShake', preset, strength }
}

export function trackShakes(effects: ChartEffect[]) {
  return effects.filter(event => event.type === 'trackShake')
}

// A short, damped impulse sampled in chart time. No timers survive a seek or retry.
export function shakeOffset(preset: ShakePreset, strength: number, elapsed: number) {
  const t = elapsed / shakeDurations[preset]
  if (t < 0 || t >= 1) return
  const amplitude = strength * 0.18 * (1 - t) ** 2
  const phase = t * Math.PI
  switch (preset) {
    case 'kick': return { x: 0, y: amplitude * Math.cos(phase * 3) }
    case 'bounce': return { x: 0, y: -amplitude * Math.cos(phase * 5) }
    case 'sway': return { x: amplitude * Math.cos(phase * 4), y: 0 }
    case 'rattle': return { x: amplitude * .8 * Math.cos(phase * 7), y: amplitude * .65 * Math.sin(phase * 9) }
  }
}

// Re-trigger on dense beats without stacking unbounded offsets.
export function shakeAt(events: TrackShake[], time: number) {
  let low = 0, high = events.length
  while (low < high) {
    const mid = (low + high) >>> 1
    if (events[mid].time <= time) low = mid + 1
    else high = mid
  }
  const hit = events[low - 1]
  return hit && shakeOffset(hit.preset, hit.strength, time - hit.time)
}

export function shakeTransform(offset: ReturnType<typeof shakeOffset>) {
  return offset ? 'translate3d(' + offset.x.toFixed(2) + 'px,' + offset.y.toFixed(2) + 'px,0)' : ''
}
