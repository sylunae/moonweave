import type { Chart, ChartTrack } from './types'

export const activeTrackId = (chart: Chart) => chart.trackId ?? 1

export function chartTracks(chart: Chart): [number, ChartTrack][] {
  return Object.entries({ ...chart.tracks, [activeTrackId(chart)]: chart }).map(([id, track]) => [Number(id), track])
}

export function chartTrackLabel(track: ChartTrack, fallback: string) {
  return [track.difficultyName, track.level].filter(Boolean).join(' · ') || fallback
}

function activateTrack(chart: Chart, trackId: number, track: ChartTrack): Chart {
  const { notes, effects, aiImportHistory, difficultyName, level, ...song } = chart
  const tracks = { ...chart.tracks, [activeTrackId(chart)]: { notes, effects, aiImportHistory, difficultyName, level } }
  delete tracks[trackId]
  return { ...song, ...track, trackId, tracks }
}

export function selectTrack(chart: Chart, id: number): Chart {
  const track = chart.tracks?.[id]
  return track ? activateTrack(chart, id, track) : chart
}

export function addTrack(chart: Chart): Chart {
  const entries = chartTracks(chart)
  let id = entries.at(-1)![0] + 1
  if (!Number.isSafeInteger(id) || id > 0xfffffffe) {
    id = 1
    for (const [existing] of entries) {
      if (existing !== id) break
      id++
    }
  }
  return activateTrack(chart, id, { notes: [], effects: [], aiImportHistory: [] })
}

export function removeTrack(chart: Chart, id: number): Chart {
  if (activeTrackId(chart) === id) {
    const replacement = Object.keys(chart.tracks ?? {})[0]
    if (!replacement) return chart
    chart = selectTrack(chart, Number(replacement))
  }
  if (!chart.tracks?.[id]) return chart
  const tracks = { ...chart.tracks }
  delete tracks[id]
  return { ...chart, tracks }
}

export const totalNotes = (chart: Chart) => chartTracks(chart).reduce((total, [, track]) => total + track.notes.length, 0)
