import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { GameSelect } from '@/components/ui/game-select'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { beatText, parseBeatInput } from '../beatInput'
import { beatAtTime } from '../tempoMap'
import { useChart } from '../ChartProvider'
import type { ChartNote } from '../types'
import type { PropertyLabel } from './NotePropertiesPanel'
import { defaultFilters, extractBeats, generateRefresh, modes, sources } from './quantization'

export function QuantizationForm({ notes, first, last, label, apply, cancel }: {
  notes: ChartNote[]; first: number; last: number; label: PropertyLabel
  apply(points: number[]): void; cancel(): void
}) {
  const { chart, currentTime } = useChart()
  const [mode, setMode] = useState<typeof modes[number]>('fixed')
  const [unit, setUnit] = useState<'rate' | 'interval'>('rate')
  const [filters, setFilters] = useState(defaultFilters)
  const [guarantee, setGuarantee] = useState(true)
  const [draft, setDraft] = useState<Record<string, string>>({})
  const change = (key: string, value: string) => setDraft(previous => ({ ...previous, [key]: value }))
  const refreshStart = useMemo(() => notes.reduce((start, note) =>
    Math.min(start, (note.animation?.keys.visualBeat?.[0]?.at ?? Infinity) + 1), first - 4), [notes, first])
  const defaults = { refreshStart, refreshEnd: last, rate: 4, interval: 0.25 }
  function read(key: keyof typeof defaults) {
    const input = draft[key]
    return input === undefined || input === beatText(defaults[key]) ? defaults[key] : parseBeatInput(input)
  }
  function field(key: keyof typeof defaults) {
    return <label className="note-property"><span>{label(key)}</span>
      <Input aria-label={label(key)} inputMode="decimal" data-draft={draft[key] === undefined ? undefined : ''}
        onKeyDown={event => { if (event.key === 'Escape') setDraft(previous => {
          const next = { ...previous }
          delete next[key]
          return next
        }) }}
        value={draft[key] ?? beatText(defaults[key])} onChange={e => change(key, e.target.value)} />
    </label>
  }
  const start = read('refreshStart') - 1, end = read('refreshEnd') - 1
  const step = unit === 'rate' ? 1 / read(unit) : read(unit)
  const rhythm = useMemo(() => extractBeats(notes, chart, filters), [notes, chart, filters])
  const judgments = useMemo(() => guarantee && mode !== 'rhythm'
    ? extractBeats(notes, chart, { ...defaultFilters, tails: true }) : [], [notes, chart, guarantee, mode])
  const result = useMemo(() => generateRefresh({ start, end, step, mode, rhythm, judgments,
    custom: mode === 'manual' ? (draft.points ?? '').split(/[,，;\n]/).filter(s => s.trim()).map(s => parseBeatInput(s) - 1) : [],
  }), [start, end, step, mode, rhythm, judgments, draft.points])
  return <>
    <div className="note-property">
      <span>{label('refreshMode')}</span>
      <GameSelect label={label('refreshMode')} value={mode} options={modes.map(key => [key, label(key)] as const)}
        onValueChange={value => setMode(value as typeof mode)} />
    </div>
    {field('refreshStart')}{field('refreshEnd')}
    {mode === 'fixed' && <>
      <div className="note-effect-actions">
        <GameSelect label={label('unit')} value={unit} options={(['rate', 'interval'] as const).map(key => [key, label(key)] as const)}
          onValueChange={value => setUnit(value as typeof unit)} />
      </div>
      {field(unit)}
      <div className="refresh-presets">{[1, 2, 3, 4, 6, 8, 16].map(rate =>
        <Button key={rate} size="sm" variant={step === 1 / rate ? 'default' : 'outline'}
          onClick={() => change(unit, unit === 'rate' || rate === 1 ? String(rate) : '1/' + rate)}>
          {unit === 'rate' || rate === 1 ? rate : '1/' + rate}
        </Button>)}</div>
    </>}
    {mode === 'rhythm' ? sources.map(key => <label className="note-property" key={key}>
      <span>{label(key)}</span><Checkbox checked={filters[key]} onCheckedChange={checked => setFilters({ ...filters, [key]: checked === true })} />
    </label>) : <label className="note-property"><span>{label('guarantee')}</span>
      <Checkbox checked={guarantee} onCheckedChange={value => setGuarantee(value === true)} />
    </label>}
    {mode === 'manual' && <>
      <label className="text-xs">{label('points')}
        <Textarea data-draft="" value={draft.points ?? ''} onChange={event => change('points', event.target.value)} />
      </label>
      <div className="refresh-presets">
        <Button size="sm" variant="outline" onClick={() => change('points',
          [draft.points, beatText(beatAtTime(chart, currentTime) + 1)].filter(Boolean).join(', '))}>{label('cursor')}</Button>
        <Button size="sm" variant="outline" onClick={() => change('points',
          rhythm.filter(at => at >= start && at <= end).map(at => beatText(at + 1)).join(', '))}>{label('extract')}</Button>
      </div>
    </>}
    <p className="note-property-empty">{label('refreshHelp')}</p>
    {result.error ? <p role="alert" className="note-property-error">{label(result.error)}</p>
      : <p className="note-property">{label('refreshCount')} · {result.points.length}</p>}
    <div className="note-effect-actions">
      <Button variant="outline" onClick={cancel}>{label('cancel')}</Button>
      <Button disabled={!!result.error} onClick={() => { if (result.points) apply(result.points) }}>{label('generate')}</Button>
    </div>
  </>
}
