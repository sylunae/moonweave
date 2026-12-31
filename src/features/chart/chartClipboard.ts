import { isHitChannel, motionChannels } from './effects/noteAnimation'
import type { ChartEffect } from './effects/scrollSpeed'
import { beatAtTime, remapBeatTime, type TempoSource } from './tempoMap'
import type { ChartNote } from './types'

interface ChartClipboard {
  chartId: string
  tempo: TempoSource
  anchorTime: number
  anchorBeat: number
  notes: ChartNote[]
  effects: ChartEffect[]
}

let clipboard: ChartClipboard | null = null

export function readChartClipboard() { return clipboard }

export function copyChartSelection(chartId: string, chart: TempoSource, notes: ChartNote[], effects: ChartEffect[], regionStart: number | undefined, subdivision: number) {
  const { bpm, offset, duration, bpmChanges } = chart
  const anchorTime = regionStart ?? [...notes, ...effects].reduce((earliest, item) => Math.min(earliest, item.time), Infinity)
  const startBeat = beatAtTime(chart, anchorTime)
  const anchorBeat = regionStart === undefined ? Math.round(startBeat * subdivision) / subdivision : startBeat
  clipboard = { chartId, tempo: { bpm, offset, duration, bpmChanges }, anchorTime, anchorBeat, notes, effects }
  return clipboard
}

export function mapChartSelection(selection: ChartClipboard, targetId: string, target: TempoSource, start: number, subdivision: number) {
  const acrossSongs = selection.chartId !== targetId
  const targetBeat = Math.round(beatAtTime(target, start) * subdivision) / subdivision
  const beatOffset = targetBeat - selection.anchorBeat
  const mapTime = acrossSongs
    ? (time: number) => remapBeatTime(selection.tempo, target, time, beatOffset)
    : (time: number) => time + (start - selection.anchorTime)
  const place = <T extends ChartNote | ChartEffect>(item: T): T => ({
    ...item,
    id: crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    time: mapTime(item.time),
    ...(item.endTime === undefined ? {} : { endTime: mapTime(item.endTime) }),
  })
  const shift = acrossSongs ? beatOffset : beatAtTime(target, start) - beatAtTime(target, selection.anchorTime)
  const schedules = new Map<number[][], number[][]>()
  const notes = selection.notes.map((original) => {
    const note = place(original)
    if (!note.animation || (!acrossSongs && !note.animation.keys.visualBeat && !note.animation.refresh)) return note
    const refresh = note.animation.refresh
    if (refresh && !schedules.has(refresh)) schedules.set(refresh, refresh.map(points => points.map(at => at + shift)))
    const keys = { ...note.animation.keys }
    for (const channel of motionChannels) {
      if (channel === 'visualBeat' && keys.visualBeat) {
        keys.visualBeat = keys.visualBeat.map(frame => ({ ...frame, at: frame.at + shift, value: frame.value + shift }))
      } else if (acrossSongs && !isHitChannel(channel) && keys[channel]) {
        keys[channel] = keys[channel].map(frame => ({ ...frame, at: frame.at + beatOffset }))
      }
    }
    return { ...note, animation: { ...note.animation, keys, ...(refresh && { refresh: schedules.get(refresh) }) } }
  })
  const effects = selection.effects.map(place)
  if ([...notes, ...effects].some(({ time, endTime = time }) => time < 0 || time > target.duration || endTime > target.duration)) return null
  return { notes, effects }
}
