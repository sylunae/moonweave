import { useCallback, useEffect, useRef, useState } from 'react'
import { AudioLines, Minus, Plus, RotateCcw } from 'lucide-react'
import { useMusicPreview } from '@/app/AppMusic'
import { useI18n } from '@/app/i18n'
import { usePreferences } from '@/app/preferences'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Slider } from '@/components/ui/slider'
import { offsetCopy } from '@/config/app'
import { BufferedPlaytestAudio } from './bufferedAudio'
import { analyzeTaps, END_MS, FIRST_MS, PULSE_MS, recordTap, ROUND_COUNT, ROUND_SIZE, TOTAL } from './calibration'
import { usePlaytestViewport } from './usePlaytestViewport'
import track from './calibration.flac?url'
import './offset.css'

const signed = (n: number) => (n > 0 ? '+' : '') + n + ' ms'

export function OffsetSettings() {
  const { preferences, setPreferences } = usePreferences()
  const { language, text } = useI18n()
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<string | null>(null)
  const value = preferences.playOffsetMs ?? 0
  const commit = useCallback((ms: number) => {
    setDraft(null)
    if (Number.isFinite(ms)) setPreferences(current => ({ ...current, playOffsetMs: ms }))
  }, [setPreferences])
  const title = offsetCopy.title[language]
  return <section className="settings-pane">
    <div className="settings-title"><span><AudioLines size={18} /></span>
      <div><h3>{title}</h3><p>{offsetCopy.hint[language]}</p></div>
    </div>
    <div className="offset-controls">
      <Slider thumbLabel={title} min={-500} max={500} step={1} value={[Number(draft ?? value) || 0]}
        onValueChange={([n]) => setDraft(String(n))} onValueCommit={([n]) => commit(n)} onPointerCancel={() => setDraft(null)} />
      <div className="flex items-center gap-1">
        <Button variant="outline" size="icon" disabled={value <= -500} aria-label="-1 ms" onClick={() => commit(value - 1)}><Minus /></Button>
        <Input aria-label={title + ' (ms)'} type="number" min={-500} max={500} step={1} value={draft ?? value}
          onChange={event => setDraft(event.target.value)}
          onBlur={event => commit(event.target.value === '' ? value : event.target.valueAsNumber)}
          onKeyDown={event => {
            if (event.key === 'Enter') event.currentTarget.blur()
            if (event.key === 'Escape') { event.stopPropagation(); setDraft(null) }
          }} />
        <span>ms</span>
        <Button variant="outline" size="icon" disabled={value >= 500} aria-label="+1 ms" onClick={() => commit(value + 1)}><Plus /></Button>
      </div>
      <Button variant="ghost" disabled={!value} onClick={() => commit(0)}><RotateCcw />{text('归零', 'Reset')}</Button>
      <Button variant="outline" onClick={() => setOpen(true)}>{offsetCopy.calibrate[language]}</Button>
    </div>
    {open && <Calibration close={() => setOpen(false)} apply={commit} />}
  </section>
}

function Calibration({ close, apply }: { close: () => void; apply: (ms: number) => void }) {
  const { preferences } = usePreferences()
  const { language, text } = useI18n()
  const { mobileWeb } = usePlaytestViewport(preferences)
  useMusicPreview(true)
  const media = useRef<HTMLAudioElement>(null)
  const [buffered] = useState(() => new BufferedPlaytestAudio())
  const lane = useRef<HTMLButtonElement>(null)
  const taps = useRef(new Map<number, number>())
  const epoch = useRef(0)
  const [phase, setPhase] = useState<'loading' | 'ready' | 'starting' | 'running' | 'done' | 'error'>('loading')
  const [baseMs, setBaseMs] = useState(preferences.playOffsetMs ?? 0)
  const [pulse, setPulse] = useState(-1)
  const serial = useRef(0)
  const [last, setLast] = useState<ReturnType<typeof recordTap> & { id: number }>()
  const [result, setResult] = useState<ReturnType<typeof analyzeTaps>>()
  const running = phase === 'running'
  const stop = useCallback(() => {
    epoch.current++
    buffered.pause()
    media.current?.pause()
  }, [buffered])

  useEffect(() => {
    const controller = new AbortController()
    const player = buffered
    const element = media.current
    setResult(undefined)
    setPhase('loading')
    const ready = () => { if (!controller.signal.aborted) setPhase('ready') }
    if (mobileWeb && typeof OfflineAudioContext !== 'undefined' && typeof AudioContext !== 'undefined') {
      void player.prepare(track, 25, controller.signal).then(ready)
    } else ready()
    return () => {
      epoch.current++
      controller.abort()
      element?.pause()
      player.dispose()
    }
  }, [buffered, mobileWeb])

  const clock = useCallback(() => buffered.active ? buffered : media.current!, [buffered])
  const start = async () => {
    const session = ++epoch.current
    setPhase('starting')
    taps.current.clear()
    setResult(undefined)
    setLast(undefined)
    setPulse(-1)
    setBaseMs(preferences.playOffsetMs ?? 0)
    const player = buffered
    try {
      if (mobileWeb) player.unlock()
      const ready = mobileWeb && await player.waitForOutput()
      if (session !== epoch.current) return
      if (!ready || !player.playFrom(0)) {
        player.active = false
        media.current!.currentTime = 0
        await media.current!.play()
      }
      if (session === epoch.current) setPhase('running')
    } catch { if (session === epoch.current) setPhase('error') }
  }

  const tap = useCallback((stamp: number) => {
    if (!running) return
    const lag = performance.now() - stamp
    const time = clock().currentTime * 1000 - (lag >= 0 && lag < 200 ? lag : 0)
    const hit = recordTap(taps.current, time, baseMs)
    setLast({ ...hit, id: ++serial.current })
  }, [baseMs, clock, running])

  useEffect(() => {
    if (!running) return
    let frame = 0
    let previous = -2
    const player = clock()
    const draw = () => {
      const time = player.currentTime * 1000
      if (time >= END_MS || player.ended) {
        stop()
        const summary = analyzeTaps(taps.current, baseMs)
        setResult(summary)
        if (summary.offset !== null) apply(summary.offset)
        setPhase('done')
        return
      }
      const position = (time - FIRST_MS - baseMs) / PULSE_MS
      const index = Math.max(-1, Math.min(TOTAL - 1, Math.round(position)))
      if (previous !== index) {
        previous = index
        setPulse(index)
      }
      const note = Math.floor(position + .75)
      const visible = note >= -1 && note < TOTAL && !taps.current.has(note)
      lane.current?.style.setProperty('--note-y', visible ? (75 + (position - note) * 100) + '%' : '-20%')
      frame = requestAnimationFrame(draw)
    }
    const key = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return
      if (event.code !== 'Space' && !preferences.playKeys.some(k => k.toLowerCase() === event.key.toLowerCase())) return
      event.preventDefault()
      if (!event.repeat) tap(event.timeStamp)
    }
    const interrupt = () => {
      if (document.hidden) { stop(); setPhase('ready') }
    }
    frame = requestAnimationFrame(draw)
    window.addEventListener('keydown', key)
    document.addEventListener('visibilitychange', interrupt)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('keydown', key)
      document.removeEventListener('visibilitychange', interrupt)
    }
  }, [apply, baseMs, clock, preferences.playKeys, running, stop, tap])

  const feedback = !last ? '' : last.delta === 0 ? text('正好', 'On time') : last.delta < 0 ? text('偏早', 'Early') : text('偏晚', 'Late')
  const reason = last?.status === 'warmup' ? text('预备', 'Warmup') : last?.status === 'repeat' ? text('重复', 'Repeat') :
    last?.status === 'outside' ? text('未计入', 'Skipped') : ''
  const round = Math.floor(pulse / ROUND_SIZE) + 1
  return <Dialog open onOpenChange={next => { if (!next) close() }}>
    <DialogContent size="md" className="offset-dialog">
      <DialogHeader>
        <DialogTitle>{offsetCopy.calibrate[language]}</DialogTitle>
        <DialogDescription>{result ? text('每拍显示相对原偏移的误差，负值偏早，正值偏晚。', 'Each hit shows the error from the starting offset. Negative is early, positive is late.') : offsetCopy.guide[language]}</DialogDescription>
      </DialogHeader>
      <audio ref={media} src={track} preload="auto" onError={() => { if (!buffered.active) { stop(); setPhase('error') } }} />
      {result ? <div className="offset-result">
        <div className="flex items-center justify-between"><span>{text('原偏移', 'Starting offset')}</span><b>{signed(result.baseMs)}</b></div>
        {result.offset === null ? <p role="alert">{offsetCopy.unstable[language]}</p> :
          <strong role="status">{text('已自动设置', 'Saved automatically')} {signed(result.offset)}</strong>}
        <span>{text('有效击打', 'Valid hits')} {result.count}/{TOTAL}{result.count > 0 && <> · {text('中位绝对偏差', 'Median absolute deviation')} {result.deviation} ms</>}</span>
      </div> : <>
        <div className="flex items-center justify-between gap-2 tabular-nums">
          <b>{text('当前偏移', 'Offset')} {signed(baseMs)}</b>
          <span>{!running ? text('约 8 秒', 'About 8 s') : pulse < 0 ? text('预备', 'Listen') :
            text('第 ' + round + ' 轮', 'Round ' + round) + ' · ' + (pulse % ROUND_SIZE + 1) + '/' + ROUND_SIZE}</span>
        </div>
        <button ref={lane} disabled={!running} data-sound="none" className="offset-lane"
          aria-label={text('击打重拍', 'Tap the accent')}
          onPointerDown={event => { if (event.button === 0 && event.isPrimary) { event.preventDefault(); tap(event.timeStamp) } }}
          onClick={event => { if (!event.detail) tap(event.timeStamp) }}>
          <i /><span>{text('判定线', 'HIT LINE')}</span>
          {running && <b>{last?.count ?? 0} / {TOTAL}</b>}
          {running && last && <strong key={last.id} className="offset-hit" data-reduced={preferences.reduceMotion}>
            <em>{reason && reason + ' · '}{feedback} {signed(last.delta)}</em>
          </strong>}
        </button>
        {phase === 'error' && <p role="alert">{text('音频播放失败，请重试。', 'Audio could not play. Try again.')}</p>}
      </>}
      <div className="offset-history">
        {Array.from({ length: ROUND_COUNT }, (_, r) => <div key={r}>
          <small>{text('第 ' + (r + 1) + ' 轮', 'Round ' + (r + 1))}</small>
          {Array.from({ length: ROUND_SIZE }, (_, i) => {
            const index = r * ROUND_SIZE + i
            const delta = taps.current.get(index)
            return <span key={i} data-active={running && pulse === index}>
              {delta === undefined ? '—' : signed(Math.round(delta))}
            </span>
          })}
        </div>)}
      </div>
      <div className="flex items-center justify-end gap-2">
        {running || phase === 'starting' ?
          <Button variant="outline" onClick={() => { stop(); setPhase('ready') }}>{text('停止', 'Stop')}</Button> :
          <Button disabled={phase === 'loading'} variant={result ? 'outline' : 'default'} onClick={start}>
            {phase === 'loading' ? text('准备中…', 'Loading…') : result ? text('重新检测', 'Retest') : text('开始检测', 'Start test')}
          </Button>}
        {result && <Button onClick={close}>{text('完成', 'Done')}</Button>}
      </div>
    </DialogContent>
  </Dialog>
}
