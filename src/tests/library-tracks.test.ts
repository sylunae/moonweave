import { describe, expect, it } from 'vitest'
import { addTrack, chartTracks, removeTrack, selectTrack } from '@/features/chart/chartTracks'
import { normalizeChart, normalizeManagedChart } from '@/features/chart/types'

describe('charts within a song', () => {
  it('migrates old charts and omits automatically created empty slots', () => {
    const note = { id: 'existing', lane: 0, time: 500, kind: 'note' }
    const chart = normalizeManagedChart({
      library: { levels: [1, 1, 8, 1], tier: 1 }, notes: [note],
      tracks: { 0: { notes: [] }, 2: { notes: [note] }, 3: { notes: [] } },
    })
    expect(chartTracks(chart).map(([id]) => id)).toEqual([2, 3])
    expect(chart).toMatchObject({ difficultyName: 'NORMAL', level: '1', notes: [note] })
    expect(selectTrack(chart, 3)).toMatchObject({ difficultyName: 'HARD', level: '8', notes: [note] })
    expect(chart.library).not.toHaveProperty('levels')
  })

  it('defaults older single-chart files to one unnamed chart and round-trips custom metadata', () => {
    const original = normalizeManagedChart({ title: 'Song' })
    expect(chartTracks(original)).toHaveLength(1)
    expect(original.difficultyName).toBeUndefined()
    expect(original.level).toBeUndefined()
    const extra = { ...addTrack(original), difficultyName: 'Nova', level: '12+' }
    const reloaded = normalizeManagedChart(JSON.parse(JSON.stringify(selectTrack(extra, 1))))
    expect(reloaded.difficultyName).toBeUndefined()
    expect(selectTrack(reloaded, 2)).toMatchObject({ title: 'Song', difficultyName: 'Nova', level: '12+' })
    expect(chartTracks(removeTrack(reloaded, 1)).map(([id]) => id)).toEqual([2])
    expect(removeTrack(original, 1)).toBe(original)
  })

  it('sanitizes inactive track fields imported from a package without overriding the song', () => {
    const chart = normalizeChart({ title: 'Song', trackId: 1, library: { tags: [null, 'pop'] },
      tracks: { 6: { difficultyName: ' Custom ', level: ' S ', notes: ['bad'], effects: null, title: 'wrong' } },
    })
    expect(chart.library?.tags).toEqual(['pop'])
    expect(selectTrack(chart, 6)).toMatchObject({ title: 'Song', difficultyName: 'Custom', level: 'S', notes: [], effects: [] })
  })
})
