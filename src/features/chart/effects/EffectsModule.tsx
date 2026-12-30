import { beatAtTime, timeAtBeat, adjacentBeatLine, type TempoSource } from '../tempoMap'
import { trackShakes, type TrackShake } from './trackShake'
import { effectLabel } from './labels'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Crosshair, Gauge, Pause, Trash2, Vibrate } from 'lucide-react'
import { useI18n } from '@/app/i18n'
import { isTouchWeb } from '@/app/mobileBack'
import { editorEffects, shakeCopy } from '@/config/app'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { EffectCatalog } from './EffectCatalog'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { useChart } from '../ChartProvider'
import type { ToolMode } from '../types'
import { normalizeEffects, scrollSpeedMap, speedEvents, type ScrollSpeedEffect as ChartEffect } from './scrollSpeed'
import { validBezier, type BezierPoints, type CurveName } from './curves'
import { CurveEditor } from './CurveEditor'

const formatTime = (time: number) => `${(time / 1000).toFixed(3)}s`

export function formatBeat(chart: TempoSource, time: number) {
  const beat = beatAtTime(chart, time) + 1
  const whole = Math.floor(beat)
  for (let denominator = 1; denominator <= 64; denominator++) {
    const numerator = Math.round((beat - whole) * denominator)
    if (Math.abs(beat - whole - numerator / denominator) < 1e-6)
      return numerator === 0 ? String(whole) : numerator === denominator ? String(whole + 1) : whole + ' + ' + numerator + '/' + denominator
  }
  return '≈' + Number(beat.toFixed(3))
}

function SpeedValue({ label, value, inherited, change }: {
  label: string; value?: string; inherited?: number; change(value?: string): void
}) {
  const { text } = useI18n()
  const current = Number(value ?? inherited)
  const adjust = (delta: number) => change(String(Math.min(10, Math.max(0, Number(((current || 0) + delta).toFixed(4))))))
  return <div className="speed-value" role="group" aria-label={label}>
    <div className="speed-row">
      <span>{label}</span>
      {inherited !== undefined && <Button size="sm" variant={value === undefined ? 'default' : 'outline'}
        aria-pressed={value === undefined} onClick={() => change(undefined)}>{text('继承', 'Inherit')}</Button>}
      <Button size="icon-sm" variant="outline" aria-label={label + ' −0.25'} onClick={() => adjust(-0.25)}>−</Button>
      <Input aria-label={label} autoFocus={inherited === undefined && !isTouchWeb()} inputMode="decimal"
        value={value ?? ''} placeholder={inherited?.toFixed(2)} onChange={e => change(e.target.value)} />
      <Button size="icon-sm" variant="outline" aria-label={label + ' +0.25'} onClick={() => adjust(0.25)}>+</Button>
    </div>
    <div className="effect-multiplier-presets">
      {[0, 0.5, 0.75, 1, 1.5, 2, 4].map(n => {
        const active = !!value?.trim() && current === n
        return <Button key={n} size="sm" variant={active ? 'default' : 'outline'} aria-pressed={active}
          title={n === 0 ? text('停速', 'Stop') : undefined} onClick={() => change(String(n))}>×{n}</Button>
      })}
    </div>
  </div>
}

export interface EffectDraft { id: string; time: number; multiplier: string; startMultiplier?: string; transition: 'instant' | 'linear'; endTime?: number; curve?: CurveName; bezier?: BezierPoints; startText?: string; endText?: string; controlTexts?: string[] }
type Draft = EffectDraft

const draftFingerprint = (draft: Draft) => JSON.stringify({
  id: draft.id, time: draft.time,
  multiplier: draft.multiplier.trim() && Number.isFinite(Number(draft.multiplier)) ? Number(draft.multiplier) : draft.multiplier,
  transition: draft.transition,
  ...(draft.transition === 'linear' ? { endTime: draft.endTime, startMultiplier: draft.startMultiplier === undefined ? undefined : draft.startMultiplier.trim() ? Number(draft.startMultiplier) : '', curve: draft.curve ?? 'linear', ...(draft.curve === 'custom' ? { bezier: draft.bezier } : {}) } : {}),
})

export function useEffectsEditor(tool: ToolMode, setTool: (tool: ToolMode) => void) {
  const { chart, activeChartId, commitEdit, setCurrentTime } = useChart()
  const { text } = useI18n()
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [picking, setPicking] = useState<'start' | 'end' | null>(null)
  const [error, setError] = useState('')
  const [pending, setPending] = useState<null | { event?: ChartEffect }>(null)
  const baseline = useRef('')
  const beforePick = useRef<Draft | null>(null)
  const dirty = !!draft && draftFingerprint(draft) !== baseline.current
  const returnTool = useRef<ToolMode>('note')
  const cancel = () => { setDraft(null); setPicking(null); setError(''); if (picking) setTool(returnTool.current) }
  const edit = (event: ChartEffect) => {
    const next = { ...event, multiplier: String(event.multiplier), startMultiplier: event.startMultiplier?.toString() }
    baseline.current = draftFingerprint(next)
    setCurrentTime(event.time); setOpen(false); setError(''); setPicking(null); setDraft(next)
  }
  const requestClose = () => { if (dirty) setPending({}); else cancel() }
  const navigate = (event: ChartEffect) => { if (dirty) setPending({ event }); else edit(event) }
  const pick = (point: 'start' | 'end') => { returnTool.current = tool; beforePick.current = draft; setError(''); setPicking(point); setTool('effect') }
  useEffect(() => { setOpen(false); setDraft(null); setPicking(null); setError(''); setPending(null) }, [activeChartId])
  useEffect(() => {
    if (!picking) return
    const keydown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      if (beforePick.current) { setDraft(beforePick.current); setPicking(null); setError(''); setTool(returnTool.current) }
      else cancel()
    }
    window.addEventListener('keydown', keydown)
    return () => window.removeEventListener('keydown', keydown)
  })
  useEffect(() => {
    if (picking && tool !== 'effect') { setPicking(null); setDraft(null); setError('') }
  }, [tool, picking])
  const draw = (time: number, end = time) => {
    if (picking && draft) { onLine(time); return }
    const existing = chart.effects.find((effect): effect is ChartEffect => effect.type === 'scrollSpeed' && Math.abs(effect.time - time) < 0.01)
    if (existing) edit(existing)
    else {
      baseline.current = ''
      setError('')
      setDraft({ id: crypto.randomUUID(), time, multiplier: '1', transition: 'instant' })
    }
    if (end > time) {
      setDraft(current => current && {
        ...current, transition: 'linear', endTime: end,
        ...(existing?.transition === 'instant' ? { startMultiplier: String(existing.multiplier), multiplier: '1' } : {}),
      })
    }
    if (picking) { setPicking(null); setTool(returnTool.current) }
  }
  const onLine = (time: number) => {
    setError('')
    if (picking === 'end' && draft) {
      if (time <= draft.time) { setError(text('终点必须晚于起点', 'End must follow start')); return }
      setDraft({ ...draft, endTime: time, endText: undefined })
    } else if (picking === 'start' && draft) {
      if (draft.transition === 'linear' && draft.endTime !== undefined && time >= draft.endTime) {
        setError(text('起点必须早于终点', 'Start must precede end')); return
      }
      setDraft({ ...draft, time, startText: undefined })
    } else return draw(time)
    setPicking(null); setTool(returnTool.current)
  }
  const save = (continueRamp = false) => {
    if (!draft || !dirty) return
    const multiplier = Number(draft.multiplier)
    const startMultiplier = draft.transition === 'linear' && draft.startMultiplier !== undefined ? Number(draft.startMultiplier) : undefined
    if (startMultiplier !== undefined && (!draft.startMultiplier?.trim() || !Number.isFinite(startMultiplier) || startMultiplier < 0 || startMultiplier > 10)) {
      setError(text('起始倍率需在 0–10 之间', 'Start multiplier must be between 0 and 10')); return
    }
    if (!draft.multiplier.trim() || !Number.isFinite(multiplier) || multiplier < 0 || multiplier > 10) {
      setError(text('倍率需在 0–10 之间', 'Multiplier must be between 0 and 10')); return
    }
    if (!Number.isFinite(draft.time) || draft.time < 0 || draft.time > chart.duration || (draft.transition === 'linear' && (!Number.isFinite(draft.endTime) || draft.endTime === undefined || draft.endTime <= draft.time || draft.endTime > chart.duration))) {
      setError(text('请选择谱面内有效的起止位置', 'Choose valid start and end positions within the chart')); return
    }
    if (draft.transition === 'linear' && draft.curve === 'custom' && (!validBezier(draft.bezier) || draft.controlTexts?.some((v) => !v.trim()))) {
      setError(text(editorEffects.invalidCurve.zh, editorEffects.invalidCurve.en)); return
    }
    const event: ChartEffect = { id: draft.id, type: 'scrollSpeed', time: draft.time, multiplier, transition: draft.transition,
      ...(draft.transition === 'linear' ? { endTime: draft.endTime, ...(startMultiplier !== undefined ? { startMultiplier } : {}), ...(draft.curve ? { curve: draft.curve } : {}), ...(draft.curve === 'custom' ? { bezier: draft.bezier } : {}) } : {}) }
    const candidates = [...chart.effects.filter((e) => e.id !== draft.id), event]
    const effects = normalizeEffects(candidates)
    if (effects.length !== candidates.length) { setError(text('变速位置重复或与渐变区间重叠', 'Duplicate position or overlapping speed transition')); return }
    commitEdit((chart) => ({ ...chart, effects }))
    if (continueRamp && event.endTime !== undefined && event.endTime < chart.duration) {
      const time = event.endTime
      const next = effects.find((item): item is ChartEffect => item.type === 'scrollSpeed' && item.time > event.time)
      if (next && next.time === time) { edit(next); return }
      const beat = beatAtTime(chart, time)
      const endTime = Math.min(next?.time ?? chart.duration, timeAtBeat(chart, beat + (beat - beatAtTime(chart, event.time))))
      baseline.current = ''
      setCurrentTime(time)
      setError('')
      setDraft({ id: crypto.randomUUID(), time, endTime, transition: 'linear', multiplier: '1', curve: event.curve, bezier: event.bezier })
      return
    }
    cancel()
  }
  return { open, setOpen, draft, setDraft: (next: Draft) => { setDraft(next); setError('') }, picking, error, cancel, requestClose, dirty, pending, navigate, onLine, save,
    dismissPending: () => setPending(null),
    discardPending: () => { const next = pending?.event; setPending(null); if (next) edit(next); else cancel() },
    draw, setSpeedAt: draw,
    add: () => { returnTool.current = tool; beforePick.current = null; setOpen(false); setDraft(null); setError(''); setPicking('start'); setTool('effect') },
    pickStart: () => pick('start'),
    pickEnd: () => pick('end'),
    edit,
    remove: (id: string) => { commitEdit((chart) => ({ ...chart, effects: chart.effects.filter((e) => e.id !== id) })); if (draft?.id === id) cancel() },
    status: picking ? { tone: 'action', title: picking === 'start' ? text('选择变速起点', 'Choose speed effect start') : text('选择渐变终点', 'Choose transition end'),
      detail: error || (draft ? text(editorEffects.back.zh, editorEffects.back.en) : text(editorEffects.draw.zh, editorEffects.draw.en)) } : null,
  }
}

export function EffectsModule({ editor, subdivision = 4, onShake, addShake }: {
  subdivision?: number
  editor: ReturnType<typeof useEffectsEditor>
  onShake?(event: TrackShake): void
  addShake?(): void
}) {
  const { chart } = useChart()
  const { text } = useI18n()
  const speeds = useMemo(() => speedEvents(chart.effects), [chart.effects])
  const shakes = useMemo(() => trackShakes(chart.effects), [chart.effects])
  const draft = editor.draft
  const index = speeds.findIndex((event) => event.id === draft?.id)
  const from = useMemo(() => draft && Number.isFinite(draft.time) ? scrollSpeedMap(speeds.filter((event) => event.id !== draft.id)).speedBefore(draft.time) : 1, [speeds, draft?.id, draft?.time])
  const beatLabel = (time?: number) => {
    if (time === undefined || !Number.isFinite(time)) return '—'
    const position = formatBeat(chart, time)
    return text('第 ' + position + ' 拍', 'Beat ' + position)
  }
  const afterBeats = (length: number) => timeAtBeat(chart, beatAtTime(chart, draft!.time) + length, 0, Infinity)
  const copy = (key: Exclude<keyof typeof editorEffects, 'curves'>) => text(editorEffects[key].zh, editorEffects[key].en)
  return <>
    <EffectCatalog open={editor.open} onOpenChange={editor.setOpen} remove={editor.remove} modules={[
      {
        type: 'scrollSpeed', title: copy('scrollSpeed'), icon: Gauge, count: speeds.length,
        addLabel: text('添加变速', 'Add speed effect'), add: editor.add, empty: text('暂无变速特效', 'No speed effects'),
        item: index => {
          const event = speeds[index]
          const curve = editorEffects.curves[event.curve ?? 'linear']
          return {
            id: event.id, edit: () => editor.edit(event),
            content: <>
              <span className="effect-list-description">
                <time>{beatLabel(event.time)}{event.endTime !== undefined && ' – ' + beatLabel(event.endTime)}</time>
                <span>{event.transition === 'instant' ? text('瞬时', 'Instant') : text(curve.zh, curve.en)}</span>
              </span>
              <strong>{event.multiplier === 0 && <Pause aria-label={text('停速', 'Stop')} />}{effectLabel(event, speeds)}</strong>
            </>,
          }
        },
      },
      {
        type: 'trackShake', title: text(...shakeCopy.title), icon: Vibrate, count: shakes.length,
        addLabel: text(...shakeCopy.add), add: () => { editor.setOpen(false); addShake?.() }, empty: text('暂无轨道震动', 'No track shakes'),
        item: index => {
          const event = shakes[index]
          const label = shakeCopy.presets[event.preset]
          return {
            id: event.id, edit: () => { editor.setOpen(false); onShake?.(event) },
            content: <><time>{beatLabel(event.time)}</time><strong>{text(label[0], label[1])} · {event.strength}%</strong></>,
          }
        },
      },
    ]} />
    <Dialog open={draft !== null && editor.picking === null} onOpenChange={(open) => { if (!open) editor.requestClose() }}>
      <DialogContent size={draft?.transition === 'linear' ? 'xl' : 'md'} className="tempo-dialog effects-dialog" onKeyDown={(event) => {
        if (event.key === 'Enter' && event.target instanceof HTMLInputElement) { event.preventDefault(); editor.save(); return }
        if ((event.ctrlKey || event.metaKey) && (event.key === 'Enter' || event.key.toLowerCase() === 's')) { event.preventDefault(); event.stopPropagation(); if (editor.dirty && !editor.pending) editor.save() }
      }}>
        <DialogHeader><DialogTitle>{text('设置变速', 'Set scroll speed')}</DialogTitle><DialogDescription>{beatLabel(draft?.time)}{editor.dirty ? ` · ${copy('changed')}` : ''}</DialogDescription></DialogHeader>
        {draft && <div className="effect-edit-fields" data-scroll-region>
          {index >= 0 && <div className="effect-navigation"><Button variant="ghost" disabled={index === 0} onClick={() => editor.navigate(speeds[index - 1])}><ChevronLeft />{copy('previous')}</Button><span>{index + 1} / {speeds.length}</span><Button variant="ghost" disabled={index + 1 === speeds.length} onClick={() => editor.navigate(speeds[index + 1])}>{copy('next')}<ChevronRight /></Button></div>}
          <div className="speed-columns">
            <div className="speed-controls">
              <div className="effect-multiplier-presets">
                {(['instant', 'linear'] as const).map(mode => <Button key={mode} aria-pressed={draft.transition === mode}
                  variant={draft.transition === mode ? 'default' : 'outline'} onClick={() => {
                    if (mode === draft.transition) return
                    const convert = mode === 'linear' && draft.endTime === undefined && (index >= 0 || draft.multiplier !== '1')
                    editor.setDraft({ ...draft, transition: mode,
                      ...(mode === 'linear' && draft.endTime === undefined ? { endTime: Math.min(chart.duration, afterBeats(1)) } : {}),
                      ...(convert ? { startMultiplier: draft.multiplier, multiplier: '1' } : {}),
                    })
                  }}>{mode === 'instant' ? text('瞬时切换', 'Instant') : text('渐变', 'Gradual')}</Button>)}
              </div>
              <div className="effect-position-fields">
                {(['start', 'end'] as const).map(key => {
                  if (key === 'end' && draft.transition === 'instant') return null
                  const time = key === 'start' ? draft.time : draft.endTime
                  const step = (direction: -1 | 1) => {
                    const next = adjacentBeatLine(chart, time ?? draft.time, subdivision, direction)
                    const invalid = !Number.isFinite(next) || next === time || (key === 'end' ? next <= draft.time : draft.transition === 'linear' && next >= (draft.endTime ?? Infinity))
                    return <Button size="icon-sm" variant="outline" disabled={invalid}
                      aria-label={copy(key) + text(direction < 0 ? '前移一格' : '后移一格', direction < 0 ? ' back one grid step' : ' forward one grid step')}
                      onClick={() => editor.setDraft(key === 'start' ? { ...draft, time: next, startText: undefined } : { ...draft, endTime: next, endText: undefined })}>
                      {direction < 0 ? <ChevronLeft /> : <ChevronRight />}</Button>
                  }
                  return <div className="speed-row" key={key}>
                    <span>{copy(key)}</span>{step(-1)}
                    <Button className="speed-position" variant="outline" aria-label={copy(key) + ' · ' + copy('pick')} title={copy('pick')}
                      onClick={key === 'start' ? editor.pickStart : editor.pickEnd}><Crosshair />{beatLabel(time)}</Button>
                    {step(1)}
                  </div>
                })}
                {draft.transition === 'linear' && <div className="effect-multiplier-presets speed-length">
                  <span>{text('拍数', 'Beats')}</span>
                  {[0.25, 0.5, 1, 2, 4, 8].map(length => {
                    const endTime = afterBeats(length)
                    const active = Math.abs((draft.endTime ?? -1) - endTime) < 0.00001
                    return <Button key={length} size="sm" variant={active ? 'default' : 'outline'} aria-pressed={active}
                      disabled={!Number.isFinite(endTime) || endTime > chart.duration}
                      onClick={() => editor.setDraft({ ...draft, endTime, endText: undefined })}>{length === 0.25 ? '¼' : length === 0.5 ? '½' : length}</Button>
                  })}
                </div>}
                <details className="speed-precision" open={draft.startText !== undefined || draft.endText !== undefined || undefined}>
                  <summary>{text('精确时间', 'Exact time')} · {Number.isFinite(draft.time) ? formatTime(draft.time) : '—'}{draft.transition === 'linear' && draft.endTime !== undefined && ' → ' + formatTime(draft.endTime)}</summary>
                  <div className="effect-position-fields">
                    <label><span>{copy('start')} (ms)</span><div><Input aria-label={`${copy('start')} (ms)`} inputMode="decimal" value={draft.startText ?? String(Number(draft.time.toFixed(5)))} onChange={(e) => editor.setDraft({ ...draft, startText: e.target.value, time: e.target.value.trim() ? Number(e.target.value) : NaN })} /></div></label>
                    {draft.transition === 'linear' && <label><span>{copy('end')} (ms)</span><div><Input aria-label={`${copy('end')} (ms)`} inputMode="decimal" placeholder="—" value={draft.endText ?? (draft.endTime === undefined ? '' : String(Number(draft.endTime.toFixed(5))))} onChange={(e) => editor.setDraft({ ...draft, endText: e.target.value, endTime: e.target.value.trim() ? Number(e.target.value) : undefined })} /></div></label>}
                  </div>
                </details>
              </div>
              {draft.transition === 'linear' && <SpeedValue label={text('起始倍率', 'Start multiplier')} value={draft.startMultiplier}
                inherited={from} change={startMultiplier => editor.setDraft({ ...draft, startMultiplier })} />}
              <SpeedValue label={text('目标倍率', 'Target multiplier')} value={draft.multiplier}
                change={multiplier => editor.setDraft({ ...draft, multiplier: multiplier ?? '' })} />
            </div>
            {draft.transition === 'linear' && <CurveEditor draft={draft} from={draft.startMultiplier?.trim() && Number.isFinite(Number(draft.startMultiplier)) ? Number(draft.startMultiplier) : from} onChange={editor.setDraft} />}
          </div>
        </div>}
        {editor.error && <p role="alert" className="effects-error">{editor.error}</p>}
        <DialogFooter><div>{index >= 0 && draft && <Button variant="destructive" onClick={() => editor.remove(draft.id)}><Trash2 />{copy('remove')}</Button>}</div><Button variant="outline" onClick={editor.requestClose}>{text('取消', 'Cancel')}</Button>
          {draft?.transition === 'linear' && (draft.endTime ?? Infinity) < chart.duration &&
            <Button variant="outline" disabled={!editor.dirty} onClick={() => editor.save(true)}>{text('保存并接续', 'Save & continue')}</Button>}
          <Button disabled={!editor.dirty} onClick={() => editor.save()}>{text('保存', 'Save')}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
    <Dialog open={editor.pending !== null} onOpenChange={(open) => { if (!open) editor.dismissPending() }}>
      <DialogContent><DialogHeader><DialogTitle>{copy('discardTitle')}</DialogTitle><DialogDescription>{copy('discardDescription')}</DialogDescription></DialogHeader><DialogFooter><Button variant="outline" onClick={editor.dismissPending}>{copy('keepEditing')}</Button><Button variant="destructive" onClick={editor.discardPending}>{copy('discard')}</Button></DialogFooter></DialogContent>
    </Dialog>
  </>
}
