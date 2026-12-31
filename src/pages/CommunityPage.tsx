import { Fragment, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { ChevronDown, Library, RotateCcw, Upload } from 'lucide-react'
import { useI18n } from '@/app/i18n'
import { AppScreen } from '@/components/layout/AppScreen'
import { ClickParticles, GameButton, GameSearch, GameTabs, GameToolbar } from '@/components/ui/game-controls'
import { GameSelect } from '@/components/ui/game-select'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useMobileBack } from '@/app/mobileBack'
import { useSound } from '@/app/sound'
import { LibraryAtmosphere } from '@/features/chart/LibraryAtmosphere'
import { appConfig, communityCopy as copy } from '@/config/app'
import { filterSongs } from '@/features/community/catalog'
import { useChart } from '@/features/chart/ChartProvider'
import { SongVersions } from '@/features/community/SongVersions'
import './community.css'

const noticeKey = 'moonweave.community-upload-notice'
let dismissedThisSession = false

function CommunityNotice() {
  const { language } = useI18n()
  const [open, setOpen] = useState(() => {
    if (dismissedThisSession) return false
    try { return localStorage.getItem(noticeKey) !== '1' } catch { return true }
  })
  return <Dialog open={open} onOpenChange={next => {
    setOpen(next)
    if (next) return
    try { localStorage.setItem(noticeKey, '1') } catch { dismissedThisSession = true }
  }}>
    <DialogContent showCloseButton={false}>
      <DialogHeader>
        <DialogTitle>{copy.noticeTitle[language]}</DialogTitle>
        <DialogDescription>{copy.noticeBody[language]}</DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <DialogClose asChild><GameButton className="primary">{copy.dismissNotice[language]}</GameButton></DialogClose>
      </DialogFooter>
    </DialogContent>
  </Dialog>
}

export default function CommunityPage({ allowCommunityNotice = true }: { allowCommunityNotice?: boolean }) {
  const { language, locale, text } = useI18n()
  const title = appConfig.navigation.community.label[language]
  const [query, setQuery] = useState('')
  const [range, setRange] = useState('all')
  const [tab, setTab] = useState('browse')
  const [expanded, setExpanded] = useState('')
  const [review, setReview] = useState('all')
  const [limit, setLimit] = useState(36)
  const [demo, setDemo] = useState(false)
  const { charts } = useChart()
  const installed = useMemo(() => demo ? undefined : new Set(charts.flatMap(c => c.library.communityId ? [c.library.communityId] : [])), [charts, demo])
  const deferredQuery = useDeferredValue(query)
  const results = useMemo(() => ({
    browse: filterSongs(deferredQuery, range, false, review, installed),
    saved: filterSongs(deferredQuery, range, true, review, installed),
  }), [deferredQuery, range, review, installed])
  const songs = tab === 'saved' ? results.saved : results.browse
  const visible = songs.slice(0, limit)
  const active = visible.find(song => song.id === expanded)
  const reset = () => { setQuery(''); setRange('all'); setReview('all'); setTab('browse') }
  const search = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const sound = useSound()
  const [searchFocused, setSearchFocused] = useState(false)
  useMobileBack(!!active, () => setExpanded(''))
  useMobileBack(searchFocused, () => search.current?.blur())

  useLayoutEffect(() => {
    const host = list.current
    const cover = host?.querySelector<HTMLElement>('.community-song[aria-expanded=true]')
    if (!host || !cover) return
    const top = cover.getBoundingClientRect().top - host.getBoundingClientRect().top
    // Keep the selected cover and beginning of the detail row in view after grid reflow.
    if (top < 0 || top + cover.offsetHeight + 160 > host.clientHeight) host.scrollTop += top - 20
  }, [expanded])

  useEffect(() => {
    setLimit(36)
    if (list.current) list.current.scrollTop = 0
  }, [songs])

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || event.isComposing ||
        document.querySelector('[role=dialog],[role=alertdialog],[role=menu],[role=listbox][data-state=open]')) return
      if (event.target === search.current) {
        if (event.key === 'Escape') { setQuery(''); search.current?.blur() }
        return
      }
      if (event.key === '/') {
        event.preventDefault()
        search.current?.focus()
      } else if (event.key === 'Escape') {
        setExpanded('')
      } else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key) && list.current) {
        const covers = Array.from(list.current.querySelectorAll<HTMLButtonElement>('.community-song'))
        const index = covers.findIndex(button => button === document.activeElement)
        if (!covers.length || (index < 0 && event.target !== document.body)) return
        const columns = covers.filter(button => button.offsetTop === covers[0].offsetTop).length
        const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns }[event.key] ?? 0
        const next = index < 0 ? 0 : index + step
        event.preventDefault()
        if (covers[next]) {
          covers[next].focus()
          sound.play('tick')
        }
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [sound])

  return <AppScreen className="game-catalog community" aria-label={title}
    style={{ '--beat': `${60 / (active?.versions[0].bpm ?? 120)}s` } as CSSProperties}>
    <LibraryAtmosphere />
    {allowCommunityNotice && <CommunityNotice />}
    <GameToolbar title={title} count={songs.length} actions={<>
      <GameButton aria-pressed={demo} onClick={() => { setDemo(!demo); reset(); setExpanded('') }}>
        {demo ? text('返回社区', 'Community') : copy.demo[language]}
      </GameButton>
      <GameButton className="primary" disabled><Upload />{copy.upload[language]}</GameButton>
    </>}>
      <GameSearch ref={search} value={query} placeholder={copy.search[language]}
        onFocus={() => setSearchFocused(true)} onBlur={() => setSearchFocused(false)} onChange={e => setQuery(e.target.value)} />
      <GameTabs label={title} value={tab} onChange={setTab} options={[
        { value: 'browse', label: copy.browse[language], count: results.browse.length },
        { value: 'saved', label: copy.saved[language], count: results.saved.length },
      ]} />
      <div className="community-filters">
        <GameSelect label={copy.quality[language]} value={review} onValueChange={setReview}
          options={[[ 'all', copy.quality[language]], ['Stable', copy.stable[language]], ['Alpha', copy.alpha[language]]]} />
        <GameSelect label={copy.level[language]} value={range} onValueChange={setRange}
          options={[[ 'all', copy.level[language]], ['low', 'Lv. 1–10'], ['mid', 'Lv. 11–20'], ['high', 'Lv. 21+']]} />
        {(query || review !== 'all' || range !== 'all') && <GameButton size="icon" aria-label={copy.reset[language]} onClick={reset}><RotateCcw /></GameButton>}
      </div>
    </GameToolbar>
    <div ref={list} className="community-list" data-scroll-region key={tab}>
      <div className="community-grid">
        {visible.map((song, index) => {
          const open = expanded === song.id
          const single = song.versions.length === 1 ? song.versions[0] : null
          return <Fragment key={song.id}>
            <button className="community-song" aria-expanded={open} aria-controls={open ? 'community-versions' : undefined}
              style={{ animationDelay: `${Math.min(index, 7) * 45}ms` }}
              onClick={() => { setExpanded(open ? '' : song.id); sound.play('tick') }}>
              <img src={`./${demo ? 'assets/images' : 'community'}/${encodeURIComponent(song.cover)}`} alt="" loading="lazy" />
              <span className="community-counts">
                {song.stable > 0 && <span title={copy.stable[language]}>Stable {song.stable}</span>}
                {song.alpha > 0 && <span title={copy.alpha[language]}>Alpha {song.alpha}</span>}
              </span>
              <strong>{song.title}</strong>
              <span className="community-artist">{song.artist}</span>
              {single && <span className="community-source">{single.uploader && `${single.uploader} · `}{single.bpm} BPM · {single.duration}</span>}
              <span className="community-levels">
                <b>{song.min ? `Lv.${song.min}${song.min === song.max ? '' : '–' + song.max}` : text('未定级', 'Unrated')}</b>
                <span>{!single
                  ? text(`${song.versions.length} 版`, `${song.versions.length} mixes`)
                  : (single?.uploader ? single.name : copy.original[language])}</span>
                <ChevronDown size={18} aria-hidden />
              </span>
            </button>
            {open && <SongVersions song={song} demo={demo} />}
          </Fragment>
        })}
        {songs.length > limit && <GameButton className="community-more" onClick={() => setLimit(limit + 36)}>
          {copy.more[language]} · {songs.length - limit}
        </GameButton>}
      </div>
      {!songs.length && <div className="library-empty">
        <Library /><h2>{copy.empty[language]}</h2>
        <GameButton onClick={reset}>{copy.reset[language]}</GameButton>
      </div>}
    </div>
    <footer className="library-keys">
      <span><kbd>← ↑ ↓ →</kbd>{text('切歌', 'Select')}</span>
      <span><kbd>Enter</kbd>{text('展开谱面', 'Show charts')}</span>
      <span><kbd>Esc</kbd>{text('收起', 'Collapse')}</span>
    </footer>
    <ClickParticles />
  </AppScreen>
}
