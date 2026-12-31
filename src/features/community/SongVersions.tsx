import { useMemo, useState } from 'react'
import { Check, Download, Music2 } from 'lucide-react'
import { useI18n } from '@/app/i18n'
import { GameButton } from '@/components/ui/game-controls'
import { GameSelect } from '@/components/ui/game-select'
import { communityCopy as copy } from '@/config/app'
import { ReleaseActions } from './ReleaseActions'
import type { SongResult } from './catalog'

type Version = SongResult['versions'][number]

function AudioGroup({ version, sort, expanded, demo }: { demo: boolean; version: Version; sort: string; expanded: boolean }) {
  const { language, locale, text } = useI18n()
  const [limit, setLimit] = useState(8)
  const [open, setOpen] = useState(expanded)
  const charts = useMemo(() => !open ? [] : [...version.charts].sort((a, b) => {
    if (sort === 'mapper') return a.mapper.localeCompare(b.mapper, locale) || a.level - b.level
    if (sort === 'review' && a.review !== b.review) return a.review === 'Stable' ? -1 : 1
    return a.level - b.level
  }), [open, version, sort, locale])

  return <details open={open} onToggle={event => setOpen(event.currentTarget.open)} className="community-audio">
    <summary>
      <Music2 size={16} aria-hidden />
      <strong>{version.uploader ? version.name : copy.original[language]}</strong>
      {version.uploader && <span>{copy.uploaded[language]} · {version.uploader}</span>}
      <span>{version.bpm} BPM · {version.duration}</span>
      <b>{version.charts.length}</b>
    </summary>
    {charts.slice(0, limit).map(c => <div className="community-version" key={c.id}>
      <b>{c.level ? 'Lv.' + c.level : text('未定级', 'Unrated')}</b>
      <span className="community-name">
        <strong>{c.name || text('自定义', 'Custom')}</strong>
        <small>{copy.mapper[language]} · {c.mapper}</small>
      </span>
      <span className="community-review" data-review={c.review}
        title={(c.review === 'Stable' ? copy.stable : copy.alpha)[language]}>{c.review}</span>
      <small>{c.notes.toLocaleString(locale)} {copy.notes[language]}</small>
      {!demo ? <span /> : c.downloaded ? <span className="community-saved"><Check size={16} />{copy.saved[language]}</span>
        : <GameButton disabled size="sm"><Download />{copy.download[language]}</GameButton>}
    </div>)}
    {!demo && open && <ReleaseActions id={version.id} downloaded={version.charts[0].downloaded} />}
    {charts.length > limit && <GameButton onClick={() => setLimit(limit + 8)}>{copy.more[language]} · {charts.length - limit}</GameButton>}
  </details>
}

export function SongVersions({ song, demo }: { song: SongResult; demo: boolean }) {
  const { language } = useI18n()
  const [sort, setSort] = useState('level')
  const [limit, setLimit] = useState(12)
  const [selection, setSelection] = useState('all')
  const selected = song.versions.find(v => v.id === selection)
  const versions = selected ? [selected] : song.versions
  return <div id="community-versions" role="group" aria-label={song.title}>
    <div className="community-detail-tools">
      <strong>{song.title}</strong>
      {song.versions.length > 1 && <GameSelect label={copy.audio[language]} value={selected?.id ?? 'all'} onValueChange={setSelection}
        options={[[ 'all', `${copy.audio[language]} (${song.versions.length})`], ...song.versions.map(v =>
          [v.id, v.uploader ? `${v.name} · ${v.uploader} · ${v.duration}` : copy.original[language]] as const)]} />}
      {demo && <GameSelect label={copy.sort[language]} value={sort} onValueChange={setSort}
        options={[[ 'level', copy.byLevel[language]], ['mapper', copy.byMapper[language]], ['review', copy.byReview[language]]]} />}
    </div>
    {versions.slice(0, limit).map((version, i) => <AudioGroup demo={demo} key={version.id + (versions.length <= 3 ? "-focused" : "-list")} expanded={i === 0 || versions.length <= 3} version={version} sort={sort} />)}
    {versions.length > limit && <GameButton onClick={() => setLimit(limit + 12)}>
      {copy.more[language]} · {versions.length - limit} {copy.versions[language]}
    </GameButton>}
  </div>
}
