import type { Chart, ChartTrack } from './types'
import type { RefreshSchedule } from './effects/positionRefresh'

// JSON lacks shared references. Use one chart-level table on disk only.
export function packRefresh(chart: Chart) {
  const table = new Map<RefreshSchedule, number>()
  function pack(track: ChartTrack) {
    if (!track.notes.some(note => note.animation?.refresh)) return track
    return { ...track, notes: track.notes.map(note => {
      if (!note.animation?.refresh) return note
      const { refresh, ...animation } = note.animation
      if (!table.has(refresh)) table.set(refresh, table.size)
      return { ...note, animation: { ...animation, refreshRef: table.get(refresh) } }
    }) }
  }
  const active = pack(chart)
  const tracks = chart.tracks && Object.fromEntries(Object.entries(chart.tracks).map(([id, track]) => [id, pack(track)]))
  return table.size ? { ...active, ...(tracks && { tracks }), refreshSchedules: [...table.keys()] } : chart
}

// Expand freshly parsed records before they can be edited or their tracks switched.
export function unpackRefresh(input: Record<string, unknown>) {
  if (!Array.isArray(input.refreshSchedules)) return input
  const { refreshSchedules, ...chart } = input
  function expand(track: ChartTrack) {
    if (!Array.isArray(track?.notes)) return track
    return { ...track, notes: track.notes.map(note => {
      const animation = note?.animation as (typeof note.animation & { refreshRef?: number })
      if (!animation || typeof animation !== 'object' || animation.refreshRef === undefined) return note
      const { refreshRef, ...rest } = animation
      const refresh = Number.isInteger(refreshRef) && Array.isArray(refreshSchedules[refreshRef])
        ? refreshSchedules[refreshRef] : undefined
      return { ...note, animation: { ...rest, refresh } }
    }) }
  }
  const raw = chart as unknown as Chart
  const tracks = raw.tracks && Object.fromEntries(Object.entries(raw.tracks).map(([id, track]) => [id, expand(track)]))
  return { ...expand(raw), ...(tracks && { tracks }) } as Record<string, unknown>
}
