import { defaultNoteAnimation, motionValue, type NoteAnimation } from '../chart/effects/noteAnimation'
import { scrollSpeedMap, type ScrollSpeedMap } from '../chart/effects/scrollSpeed'
import { beatAtTime, timeAtBeat, type TempoSource } from '../chart/tempoMap'
import { createEditorNoteIndex, visibleEditorNotes } from '../chart/editorTimeline'
import type { ChartNote } from '../chart/types'
import type { VisualNote } from './speedGeometry'
import { refreshBeat } from '../chart/effects/positionRefresh'
import { JUDGMENT_LINE_Y, normalizeLaneTilt, TRACK_TOP_SCALE_RANGE } from './playtestGeometry'

const unitScroll = scrollSpeedMap([])

// Inverse of visualScreenY in the note shader, including the extension below the line.
export function screenDistance(percent: number, tilt: number, line: number) {
  const y = percent / (100 * line)
  const range = normalizeLaneTilt(tilt) * TRACK_TOP_SCALE_RANGE
  if (range < 0.0001) return 1 - y
  const logTop = Math.log1p(-range)
  return y > 1 ? (y - 1) * range / logTop : Math.log1p(range * (y - 1)) / logTop
}

/** Integrate signed note speed × global speed. Cache the prefix at each discontinuity. */
export function compileMotion(animation: NoteAnimation, global: ScrollSpeedMap, tempo: TempoSource) {
  if (animation.independent) global = unitScroll
  const keys = animation.keys.speed ?? []
  const toTime = (beat: number) => timeAtBeat(tempo, beat, -Infinity, Infinity)
  const boundaries = new Set<number>([0])
  const turns = keys.map(key => toTime(key.at))
  for (let i = 1; i < keys.length; i++) {
    const left = keys[i - 1], right = keys[i]
    if (left.curve === 'step' || left.value * right.value >= 0) continue
    let lo = left.at, hi = right.at
    for (let n = 0; n < 48; n++) {
      const mid = (lo + hi) / 2
      if (motionValue(keys, mid, animation.speed) * left.value > 0) lo = mid
      else hi = mid
    }
    turns.push(toTime((lo + hi) / 2))
  }
  turns.sort((a, b) => a - b)
  if (keys.length) {
    for (const turn of turns) boundaries.add(turn)
    for (const segment of global.segments) boundaries.add(segment.time)
    for (const change of tempo.bpmChanges) boundaries.add(change.time)
  }
  const times = [...boundaries].sort((a, b) => a - b)
  const positions = [0]
  const speed = (t: number) => global.speedAt(t) * motionValue(keys, beatAtTime(tempo, t), animation.speed)
  // Three interior Gauss points exactly integrate the quartic product on each interval,
  // including smoothstep and BPM changes, without sampling across a step boundary.
  const integral = (a: number, b: number) => {
    const half = (b - a) / 2, mid = a + half, delta = half * Math.sqrt(3 / 5)
    return half * (5 * speed(mid - delta) + 8 * speed(mid) + 5 * speed(mid + delta)) / 9
  }
  for (let i = 1; i < times.length; i++) positions.push(positions[i - 1] + integral(times[i - 1], times[i]))
  const positionAt = (time: number) => {
    if (!keys.length) return global.positionAt(time) * animation.speed
    const i = Math.max(0, upperBound(times, time) - 1)
    return positions[i] + integral(times[i], time)
  }
  const bounds = (start: number, end: number) => {
    const head = positionAt(start), tail = positionAt(end)
    let low = Math.min(head, tail), high = Math.max(head, tail)
    for (let i = upperBound(turns, start); i < turns.length && turns[i] < end; i++) {
      const p = positionAt(turns[i])
      low = Math.min(low, p); high = Math.max(high, p)
    }
    return { head, low, high }
  }
  return { positionAt, bounds }
}

function upperBound(values: number[], at: number) {
  let low = 0, high = values.length
  while (low < high) {
    const mid = (low + high) >>> 1
    if (values[mid] <= at) low = mid + 1
    else high = mid
  }
  return low
}

/** Identical approach curves share a visibility index, regardless of hit animation. */
export function groupNoteMotion(notes: ChartNote[]) {
  const schedules = new Map<number[][], number>()
  const batches = new Map<string, { animation: NoteAnimation; notes: ChartNote[] }>()
  for (const note of notes) {
    const animation = note.animation ?? defaultNoteAnimation
    const { speed, keys } = animation
    const refresh = animation.refresh
    if (refresh && !schedules.has(refresh)) schedules.set(refresh, schedules.size)
    const signature = JSON.stringify([refresh && schedules.get(refresh), speed, animation.independent, keys.visualBeat, keys.speed, keys.offset, keys.opacity, keys.screenY, keys.screenY?.length ? note.time : null])
    let batch = batches.get(signature)
    if (!batch) batches.set(signature, batch = { animation, notes: [] })
    batch.notes.push(note)
  }
  return batches.values()
}

export class MotionGeometry {
  readonly motion: ReturnType<typeof compileMotion>
  private readonly index: ReturnType<typeof createEditorNoteIndex>
  private readonly opacityBeforeFirstKey: number
  private readonly anchor?: { time: number; position: number; hit: number; head: number; incoming: number }
  private readonly scratch: VisualNote[] = []
  constructor(readonly animation: NoteAnimation, notes: ChartNote[], global: ScrollSpeedMap, private readonly tempo: TempoSource) {
    this.motion = compileMotion(animation, global, tempo)
    const last = animation.keys.screenY?.at(-1)
    if (last && notes.length) {
      const time = timeAtBeat(tempo, last.at, -Infinity, Infinity)
      const hit = notes[0].time
      // Sample just before judgment: a step back to 1× on the hit must not collapse the stem.
      const incoming = motionValue(animation.keys.speed, beatAtTime(tempo, hit) - 1e-8, animation.speed)
      this.anchor = { time, hit, incoming, position: this.motion.positionAt(time), head: this.motion.positionAt(hit) }
    }
    const firstOpacity = animation.keys.opacity?.[0]
    // Carry an initial hide key back through the countdown before the song.
    this.opacityBeforeFirstKey = firstOpacity?.value === 0 && firstOpacity.at <= beatAtTime(tempo, 0) ? 0 : 100
    this.index = createEditorNoteIndex(notes.map((note): VisualNote => {
      const end = note.endTime ?? note.time
      const { head, low, high } = this.motion.bounds(note.time, end)
      return { ...note, sourceId: note.id, sourceTime: note.time, sourceEndTime: end,
        time: low, endTime: high, head }
    }))
  }
  append(output: VisualNote[], time: number, beat: number, horizon: number, globalPosition: number, from: number, to: number, tilt = 0, line = JUDGMENT_LINE_Y) {
    const opacity = motionValue(this.animation.keys.opacity, beat, this.opacityBeforeFirstKey) / 100
    if (opacity <= 0) return
    // Freeze only position channels. Opacity and successful-hit feedback stay live.
    const sampled = refreshBeat(this.animation.refresh, beat)
    if (sampled !== beat) {
      beat = sampled
      time = timeAtBeat(this.tempo, beat, -Infinity, Infinity)
    }
    const offset = motionValue(this.animation.keys.offset, beat, 0) * horizon / 100
    // Remap only the viewing position. Indexed heads, hold bounds and judgment stay on chart time.
    const clock = this.animation.keys.visualBeat
    const sampleTime = clock && clock.length >= 2 && beat >= clock[0].at && beat <= clock[clock.length - 1].at
      ? timeAtBeat(this.tempo, motionValue(clock, beat, beat), -Infinity, Infinity) : time
    const position = this.motion.positionAt(sampleTime)
    let shift = globalPosition - position + offset
    const frames = this.animation.keys.screenY
    const anchor = this.anchor
    if (anchor && frames && beat >= frames[0].at && time < anchor.hit) {
      // After the final pin, fit the integrated speed profile to the distance left.
      const total = anchor.head - anchor.position
      const remaining = time <= anchor.time ? 1 : Math.abs(total) > 1e-7
        ? (anchor.head - this.motion.positionAt(time)) / total : (anchor.hit - time) / (anchor.hit - anchor.time)
      const distance = screenDistance(motionValue(frames, beat, 0), tilt, line)
      shift = globalPosition - anchor.head + horizon * distance * remaining + offset
    }
    visibleEditorNotes(this.index, from - shift, to - shift, this.scratch)
    // Size the stem by the final approach from the first pin onward. A speed
    // step changes the head's travel, never the length of a visible dive.
    const approach = anchor && this.animation.independent && frames && beat >= frames[0].at
      ? anchor.incoming
      : 0
    for (const note of this.scratch) {
      if (note.kind === 'hold' && anchor) {
        const duration = note.sourceEndTime - note.sourceTime
        const remaining = note.sourceEndTime - Math.max(time, note.sourceTime)
        const length = (note.endTime ?? anchor.head) - anchor.head
        note.tailExtension = remaining > 0 && approach > 1
          ? Math.max(0, approach - length / duration) * remaining : 0
      }
      note.shift = shift
      if (note.kind === 'hold' && this.animation.refresh) note.sampleTime = time
      note.opacity = opacity
      output.push(note)
    }
  }
}
