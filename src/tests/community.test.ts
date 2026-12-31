import { expect, it } from 'vitest'
import { filterSongs } from '@/features/community/catalog'

it('keeps different mappers at the same level and audio under one song', () => {
  const songs = filterSongs('414 per speed original lv.19', 'mid', false)
  expect(songs).toHaveLength(1)
  expect(songs[0].versions).toHaveLength(1)
  expect(songs[0].versions[0].charts.map(c => c.mapper)).toEqual(['Mori', 'Aster'])
  expect(songs[0]).toMatchObject({ stable: 1, alpha: 1, min: 19, max: 19 })
})

it('groups downloaded charts by their own audio and hides empty versions', () => {
  const [first, second] = filterSongs('', 'all', true)
  expect(first.versions.some(v => v.id === 't-short')).toBe(false)
  expect(first.versions[0].charts.map(c => c.level)).toEqual([5, 19])
  expect(second.versions.map(v => v.id)).toEqual(['a-main', 'a-live'])
  expect(filterSongs(' mori ', 'mid', true)[0].versions[0].charts.map(c => c.id)).toEqual(['t3'])
  expect(filterSongs('phase 09', 'low', false)).toEqual([])
})

it('matches all words on one chart, combining song, version, mapper and status', () => {
  const result = filterSongs(' ４１４  short KITE ', 'high', false, 'Alpha')
  expect(result[0].versions[0].charts.map(c => c.name)).toEqual(['Burst'])
  expect(filterSongs('414 Short Kite', 'high', false, 'Stable')).toEqual([])
  expect(filterSongs('414 Original Burst', 'all', false)).toEqual([])
  expect(filterSongs('414 Lv.1', 'all', false)).toEqual([])
  expect(filterSongs('414 original lv19', 'all', false, 'Stable')[0]).toMatchObject({ count: 1, alpha: 0 })
  expect(filterSongs('北窗 live', 'all', true, 'Alpha')[0].versions[0].uploader).toBe('Kite')
})

it('keeps independently uploaded cuts distinct even with identical title, artist and version name', () => {
  const cuts = filterSongs('414 Game Cut', 'all', false)
  expect(cuts.map(c => c.id)).toEqual(['cut-a', 'cut-b'])
  expect(cuts.map(c => c.versions[0].duration)).toEqual(['1:49', '1:53'])
  expect(filterSongs('414 海盐', 'all', false).map(c => c.id)).toEqual(['cut-a'])
  expect(filterSongs('414 @海盐', 'all', false)).toEqual([])
})

it('exercises large collections, reused audio, mapper search and pagination', () => {
  const songs = filterSongs('', 'all', false)
  expect(songs).toHaveLength(70)
  expect(songs[0].versions).toHaveLength(12)
  const club = filterSongs('414 club mix', 'all', false)[0].versions[0]
  expect(new Set(club.charts.map(c => c.mapper)).size).toBe(32)
  expect(filterSongs('414 club @澄空', 'all', false)[0].count).toBe(1)
  const charts = songs.flatMap(song => song.versions.flatMap(v => v.charts))
  expect(new Set(charts.map(c => c.id)).size).toBe(charts.length)
})
