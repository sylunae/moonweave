import releases from '@/shared/community.json'
type Review = 'Stable' | 'Alpha'

function chart(id: string, level: number, name: string, mapper: string, notes: number, review: Review, downloaded = false) {
  return { id, level, name, mapper, notes, review, downloaded }
}

function audio(id: string, name: string, uploader: string | null, bpm: number, duration: string, charts: ReturnType<typeof chart>[]) {
  return { id, name, uploader, bpm, duration, charts }
}

const mappers = [
  '澄空', 'Sora', '柠夏', 'Yuzu', 'Echo', '白川', '花火', 'Mika', '北辰', 'Frost', 'Nox', '夏至',
  '灯里', 'Rune', '雨森', '白夜', 'Rika', '弦月', 'Haru', 'Kuro', 'Iris', '叶子', 'Nova', '浅海',
  'Lime', '阿青', '雪见', 'Finn', 'Miu', 'Aria', '小岚', 'Zero',
]
const patterns = ['Breeze', '回声', 'Pulse', '夜行', 'Bloom', '星轨', 'Cascade', '流光']
function mockCharts(audioId: string, seed: number, count: number) {
  return Array.from({ length: count }, (_, i) => {
    const mapper = mappers[(seed + i * 7) % mappers.length]
    const level = 3 + (seed * 5 + i * 11) % 28
    const name = patterns[(seed + i) % patterns.length]
    return chart(`${audioId}-${i}`, level, name, mapper, 100 + level * 57 + i * 9,
      (seed + i) % 3 ? 'Alpha' : 'Stable', (seed + i * 5) % 23 === 0)
  })
}

// These multi-audio collections model explicit, curated links. Never infer them from titles.
const collections = [
  { id: 'tide', title: '414 per speed', cover: '414 per speed.jpg', artist: 'Nami', versions: [
    audio('t-main', 'Original', null, 156, '2:34', [
      chart('t1', 5, 'Easy', 'Mori', 342, 'Stable', true),
      chart('t2', 12, 'Normal', 'Kite', 714, 'Stable'),
      chart('t3', 19, 'High Tide', 'Mori', 1208, 'Stable', true),
      chart('t4', 19, 'Moonfall', 'Aster', 1156, 'Alpha'),
      chart('t5', 26, 'Eclipse', 'Lyn', 1860, 'Alpha'),
    ]),
    audio('t-short', 'Short Edit', 'Rei', 156, '1:28', [
      chart('t6', 8, 'Light', 'Rei', 302, 'Stable'),
      chart('t7', 14, 'Rush', '小满', 583, 'Alpha'),
      chart('t8', 22, 'Burst', 'Kite', 956, 'Alpha'),
    ]),
    audio('t-extended', 'Extended Mix', 'Aster', 172, '4:16', [
      chart('t9', 24, 'Marathon', 'Aster', 2594, 'Alpha'),
    ]),
    ...['Club Mix', 'Piano', 'Festival Cut', 'Nightcore', 'Radio Edit', 'Acoustic', 'VIP Mix', 'Instrumental', 'Finale'].map((name, i) => {
      const id = `t-mix-${i}`
      return audio(id, name, mappers[i], 144 + 4 * i, `${2 + i % 3}:${12 + i * 5}`, mockCharts(id, i + 1, i ? 5 + i : 32))
    }),
  ] },
  { id: 'relay', title: 'Cybernetic Vampire', cover: 'Cybernetic Vampire.webp', artist: 'Phase 09', versions: [
    audio('r-main', 'Original', null, 180, '2:08', [
      chart('r1', 11, 'Normal', 'Lyn', 604, 'Stable'),
      chart('r2', 21, 'Overdrive', 'Kite', 1264, 'Stable'),
      chart('r3', 29, 'Feedback', 'Rei', 2012, 'Alpha'),
    ]),
  ] },
  { id: 'rain', title: 'Field of hopes and dreams', cover: 'Field of hopes and dreams.jpg', artist: '北窗', versions: [
    audio('a-main', 'Original', null, 112, '3:12', [
      chart('a1', 3, 'Easy', '小满', 278, 'Stable'),
      chart('a2', 9, 'Normal', '小满', 692, 'Stable', true),
    ]),
    audio('a-live', 'Live', 'Kite', 120, '3:48', [
      chart('a3', 15, 'Encore', 'Aster', 1020, 'Alpha', true),
    ]),
  ] },
  { id: 'orbit', title: 'Looping the Rooms', cover: 'Looping the Rooms.jpg', artist: 'Nami × Phase 09', versions: [
    audio('o-main', 'Original', null, 196, '1:52', [
      chart('o1', 17, 'Hard', 'Rei', 904, 'Alpha'),
      chart('o2', 24, 'Satellite', 'Lyn', 1388, 'Alpha'),
    ]),
  ] },
]

const titles = [
  '微光列车', 'Starlit Pier', '潮汐信号', 'Rain Check', '透明な朝', '日落飞行', '雾中来信', 'Lunar Dust',
  'Blue Hour', '玻璃海', '夏日放映室', 'Night Circuit', '无人岛', '风铃与蝉鸣', 'Daybreak', '空白卡带',
  '薄明', 'Gravity Well', '独角戏', '十六夜', 'Lost Frequency', '南风', 'Silent Orbit', '凌晨四点',
  'Afterimage', '橙色预报', '星落平原', 'Digital Garden', '风向标', '纸飞机', 'Silver Line', '落日余晖',
  '逆流时针', 'Memory Lane', '萤火之森', '白昼流星', 'Round Trip', '花火大会', 'Signal Lost', '青空航线',
  'Moonlit Garden', '风雪夜归人', 'Astral Bloom', '小行星带', 'Parallel Lines', '热带气旋', '夜航', '碎片回收站',
  '浅蓝色的梦', 'Neon Skyline', '长夜未央', '空想科学', '海底二万里', 'Polaris', '向日葵', 'Twilight Drive',
  '冰川回响', 'Nocturne', '冬日快车', 'Cloud Atlas', '水中月', '万有引力', 'Blue Shift', '一千零一夜',
]
const artists = ['澪音', 'Arca Lane', '海岸线', 'Lumen', '七月邮局', 'Studio K', '晴空研究所', 'Rin', '弥生']
const uploads = [
  { title: '414 per speed', artist: 'Nami', cover: collections[0].cover,
    source: audio('cut-a', 'Game Cut', '海盐', 156, '1:49', mockCharts('cut-a', 8, 4)) },
  { title: '414 per speed', artist: 'Nami', cover: collections[0].cover,
    source: audio('cut-b', 'Game Cut', '星野', 158, '1:53', mockCharts('cut-b', 6, 3)) },
  ...titles.map((title, i) => {
    const id = `upload-${i}`
    return {
      title, artist: artists[i % artists.length], cover: collections[(i * 3 + Math.floor(i / 4)) % 4].cover,
      source: audio(id, ['Full', 'TV Size', 'Radio Edit', 'Live', 'Remix'][i % 5], mappers[i % mappers.length],
        96 + (i * 13) % 120, `${1 + i % 4}:${String(i * 7 % 60).padStart(2, '0')}`, mockCharts(id, i + 11, 1 + i * 7 % 15)),
    }
  }),
]

// With no confirmed collection, each audio ID stands alone, even with identical metadata.
const sampleSongs = [...collections, ...uploads.map(({ source, ...metadata }) => ({
  ...metadata, id: source.id, versions: [source],
}))]

const normalize = (value: string) => value.normalize('NFKC').toLowerCase()
const published = releases.map(item => ({
  id: item.id, title: item.title, artist: item.artist, cover: item.cover,
  versions: [audio(item.id, 'Original', null, item.bpm,
    Math.floor(item.duration / 60) + ':' + String(item.duration % 60).padStart(2, '0'),
    [chart(item.id, item.level, item.name, 'Sylunae', item.notes, 'Alpha')])],
}))

const indexSongs = (songs: typeof sampleSongs) => songs.map(song => ({
  ...song,
  versions: song.versions.map(version => ({
    ...version,
    charts: version.charts.map(c => ({
      ...c,
      search: normalize([song.title, song.artist, version.name, version.uploader ?? '原版', version.bpm,
        version.duration, c.name, c.mapper, c.review, c.level].join(' ')),
    })),
  })),
}))

const demoCatalog = indexSongs(sampleSongs)
const releaseCatalog = indexSongs(published)

export function filterSongs(query: string, range: string, downloadedOnly: boolean, review = 'all', installed?: ReadonlySet<string>) {
  const catalog = installed ? releaseCatalog : demoCatalog
  const terms = normalize(query).trim().split(/\s+/).map(term => {
    const level = /^lv\.?(\d+)$/.exec(term)
    return level ? Number(level[1]) : term
  })
  return catalog.flatMap(song => {
    let stable = 0, count = 0, min = Infinity, max = 0
    const versions = song.versions.flatMap(version => {
      const charts = version.charts.map(c => installed ? { ...c, downloaded: installed.has(c.id) } : c).filter(c =>
        (!downloadedOnly || c.downloaded) &&
        (review === 'all' || review === c.review) &&
        (range === 'all' || (range === 'low' ? c.level > 0 && c.level <= 10 : range === 'mid' ? c.level > 10 && c.level <= 20 : c.level > 20)) &&
        terms.every(term => {
          if (typeof term === 'number') return c.level === term
          if (term.startsWith('@')) return normalize(c.mapper).startsWith(term.slice(1))
          return c.search.includes(term)
        })
      )
      for (const c of charts) {
        count++
        if (c.review === 'Stable') stable++
        min = Math.min(min, c.level)
        max = Math.max(max, c.level)
      }
      return charts.length ? [{ ...version, charts }] : []
    })
    return count ? [{ ...song, versions, stable, alpha: count - stable, count, min, max }] : []
  })
}

export type SongResult = ReturnType<typeof filterSongs>[number]
