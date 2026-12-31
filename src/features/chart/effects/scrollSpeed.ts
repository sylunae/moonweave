import { normalizeShake, type TrackShake } from './trackShake'
import { bezierCoordinate, curvePoints, curvePresets, validBezier, type BezierPoints, type CurveName } from './curves'

export interface ScrollSpeedEffect {
  id: string
  type: 'scrollSpeed'
  time: number
  multiplier: number
  startMultiplier?: number
  transition: 'instant' | 'linear'
  endTime?: number
  curve?: CurveName
  bezier?: BezierPoints
}

export type ChartEffect = ScrollSpeedEffect | TrackShake

export function speedEvents(effects: ChartEffect[]) {
  return effects.filter(event => event.type === 'scrollSpeed')
}

/** Shared by import, editor validation, and the runtime. Earlier valid events win. */
export function normalizeEffects(input: unknown): ChartEffect[] {
  if (!Array.isArray(input)) return []
  const candidates: ChartEffect[] = []
  for (const value of input) {
    if (!value || typeof value !== 'object') continue
    if ((value as Partial<ChartEffect>).type === 'trackShake') {
      const shake = normalizeShake(value)
      if (shake) candidates.push(shake)
      continue
    }
    const e = value as Partial<ScrollSpeedEffect>
    if (e.type !== 'scrollSpeed' || typeof e.id !== 'string' || !e.id
      || !Number.isFinite(e.time) || e.time! < 0
      || !Number.isFinite(e.multiplier) || e.multiplier! < 0 || e.multiplier! > 10
      || (e.transition !== 'instant' && e.transition !== 'linear')
      || (e.transition === 'linear' && (!Number.isFinite(e.endTime) || e.endTime! <= e.time!))) continue
    if (e.transition === 'linear' && e.startMultiplier !== undefined
      && (!Number.isFinite(e.startMultiplier) || e.startMultiplier < 0 || e.startMultiplier > 10)) continue
    if (e.transition === 'linear' && e.curve !== undefined
      && (!(e.curve === 'custom' || Object.hasOwn(curvePresets, e.curve)) || (e.curve === 'custom' && !validBezier(e.bezier)))) continue
    candidates.push({ id: e.id, type: e.type, time: e.time!, multiplier: e.multiplier!, transition: e.transition,
      ...(e.transition === 'linear' ? { endTime: e.endTime!,
        ...(e.startMultiplier !== undefined ? { startMultiplier: e.startMultiplier } : {}), ...(e.curve ? { curve: e.curve } : {}),
        ...(e.curve === 'custom' ? { bezier: [...e.bezier!] as BezierPoints } : {}) } : {}) })
  }
  candidates.sort((a, b) => a.time - b.time)
  const result: ChartEffect[] = []
  const ids = new Set<string>()
  let previous: ScrollSpeedEffect | undefined
  let lastShake = -Infinity
  for (const event of candidates) {
    if (ids.has(event.id)) continue
    if (event.type === 'trackShake') {
      if (event.time - lastShake < 0.01) continue
      lastShake = event.time
    } else {
      if (previous && (event.time === previous.time || event.time < (previous.endTime ?? previous.time))) continue
      previous = event
    }
    result.push(event); ids.add(event.id)
  }
  return result
}

export interface SpeedSegment {
  time: number
  endTime: number
  position: number
  speed: number
  slope: number
}

const caches = new WeakMap<ChartEffect[], ScrollSpeedMap>()

/** Nonnegative speed makes distance monotonic, but stops make its inverse non-unique. */
export class ScrollSpeedMap {
  readonly segments: SpeedSegment[] = []
  constructor(effects: ChartEffect[]) {
    let time = 0, position = 0, speed = 1
    const append = (endTime: number, slope = 0) => {
      this.segments.push({ time, endTime, position, speed, slope })
      const length = endTime - time
      position += length * speed + slope * length * length / 2
      speed += slope * length
      time = endTime
    }
    for (const event of speedEvents(normalizeEffects(effects))) {
      if (event.time > time) append(event.time)
      if (event.transition === 'linear') {
        speed = event.startMultiplier ?? speed
        const start = event.time, duration = event.endTime! - start, from = speed
        // Sample once when the map is built; playback retains binary search and cheap linear integration.
        const steps = !event.curve || event.curve === 'linear' ? 1 : 128
        const points = curvePoints(event.curve, event.bezier)
        for (let i = 1; i <= steps; i++) {
          // Sampling the Bezier parameter also resolves steep curves near either endpoint.
          const t = i / steps
          const end = start + duration * (steps === 1 ? t : bezierCoordinate(t, points[0], points[2]))
          const target = from + (event.multiplier - from) * (steps === 1 ? 1 : bezierCoordinate(t, points[1], points[3]))
          if (end <= time) continue
          append(end, (target - speed) / (end - time))
        }
      }
      speed = event.multiplier
    }
    this.segments.push({ time, endTime: Infinity, position, speed, slope: 0 })
  }
  private segment(time: number) {
    let lo = 0, hi = this.segments.length
    while (lo < hi) {
      const mid = (lo + hi) >>> 1
      if (this.segments[mid].time <= time) lo = mid + 1
      else hi = mid
    }
    return this.segments[Math.max(0, lo - 1)]
  }
  positionAt(time: number) {
    if (time < 0) return time
    const segment = this.segment(time), delta = time - segment.time
    return segment.position + delta * segment.speed + segment.slope * delta * delta / 2
  }
  /** At a stop, choose the time closest to the pointer anchor or viewport edge. */
  timeAtPosition(position: number, anchor: number) {
    if (position < 0) return position
    let lo = 0, hi = this.segments.length
    while (lo < hi) {
      const mid = (lo + hi) >>> 1
      const segment = this.segments[mid]
      if (segment.position < position || (segment.position === position && segment.time <= anchor)) lo = mid + 1
      else hi = mid
    }
    const segment = this.segments[Math.max(0, lo - 1)]
    const { time, endTime, speed, slope } = segment
    const distance = position - segment.position
    if (speed === 0 && slope === 0) return distance > 0 ? endTime : Math.min(endTime, Math.max(time, anchor))
    if (distance <= 0) return time
    // Invert the integrated linear speed using the mean of start and end speeds.
    const finalSpeed = Math.sqrt(Math.max(0, speed * speed + 2 * slope * distance))
    return Math.min(endTime, time + 2 * distance / (speed + finalSpeed))
  }
  speedAt(time: number) {
    if (time < 0) return 1
    const segment = this.segment(time)
    return Math.max(0, segment.speed + segment.slope * (time - segment.time))
  }
  /** Start a ramp with the preceding event's target, including at a shared boundary. */
  speedBefore(time: number) {
    if (time <= 0) return 1
    let lo = 0, hi = this.segments.length
    while (lo < hi) {
      const mid = (lo + hi) >>> 1
      if (this.segments[mid].time < time) lo = mid + 1
      else hi = mid
    }
    const segment = this.segments[Math.max(0, lo - 1)]
    return Math.max(0, segment.speed + segment.slope * (time - segment.time))
  }
}

export function scrollSpeedMap(effects: ChartEffect[]) {
  let map = caches.get(effects)
  if (!map) { map = new ScrollSpeedMap(effects); caches.set(effects, map) }
  return map
}
