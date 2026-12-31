import { useMemo } from 'react'
import { Pause, Vibrate } from 'lucide-react'
import { useI18n } from '@/app/i18n'
import { editorEffects, shakeCopy } from '@/config/app'
import { createEditorNoteIndex, visibleEditorNotes } from '../editorTimeline'
import { effectLabel } from './labels'
import type { ChartEffect } from './scrollSpeed'

const markerHeight = 26

interface Props {
  previewSpeed?: boolean
  selectedShake?: string | null
  effects: ChartEffect[]
  from: number
  to: number
  height: number
  yAt(time: number): number
  onDraw?: React.PointerEventHandler<HTMLDivElement>
  onEdit(effect: ChartEffect): void
}

export function EffectMarkers({ previewSpeed, selectedShake, effects, from, to, height, yAt, onEdit, onDraw }: Props) {
  const { text } = useI18n()
  const { index, byId } = useMemo(() => ({
    index: createEditorNoteIndex(effects.map((effect) => ({ ...effect, lane: 0, kind: effect.type === 'scrollSpeed' && effect.transition === 'linear' ? 'hold' : 'note' }))),
    byId: new Map(effects.map((effect) => [effect.id, effect])),
  }), [effects])
  const markers = useMemo(() => {
    const visible = visibleEditorNotes(index, from, to)
    // The index returns instants and ramps separately. Stack compressed labels in time order.
    return previewSpeed ? visible.sort((a, b) => a.time - b.time) : visible
  }, [index, from, to, previewSpeed])
  let previousTop = Infinity
  return <div className="effect-marker-rail" onPointerDown={onDraw} title={text("点击变速 · 拖动渐变", "Click for speed · Drag for a ramp")} aria-label={text('特效标记', 'Effect markers')}>
    {markers.map((marker) => {
      const effect = byId.get(marker.id)!
      const startY = yAt(effect.time)
      if (effect.type === 'trackShake') {
        const label = [text(...shakeCopy.title), text(shakeCopy.presets[effect.preset][0], shakeCopy.presets[effect.preset][1]), effect.strength + '%'].join(' · ')
        return <button key={effect.id} className="shake-marker" aria-pressed={selectedShake === effect.id} title={label} aria-label={label}
          style={{ top: startY - 11 }} onPointerDown={event => event.stopPropagation()} onClick={() => onEdit(effect)}>
          <Vibrate />
        </button>
      }
      // Time runs upward. Keep instant markers above the end of a preceding ramp.
      const naturalTop = effect.transition === 'instant'
        ? startY - markerHeight
        : Math.max(0, yAt(effect.endTime ?? effect.time))
      const bottom = Math.min(height, startY, previousTop)
      const top = previewSpeed ? Math.min(naturalTop, bottom - markerHeight) : naturalTop
      if (previewSpeed && naturalTop < height) previousTop = top
      const curve = editorEffects.curves[effect.curve ?? 'linear']
      const label = `${effectLabel(effect, effects)} · ${effect.transition === 'linear' ? text(curve.zh, curve.en) : text('瞬时', 'Instant')}`
      return <button key={effect.id} className="effect-marker" title={label} aria-label={label} data-transition={effect.transition} style={{ top, height: Math.max(markerHeight, bottom - top) }} onPointerDown={(event) => event.stopPropagation()} onClick={() => onEdit(effect)}>
        <span>{effect.multiplier === 0 && <Pause aria-label={text('停速', 'Stop')} />}{effectLabel(effect, effects)}</span>
      </button>
    })}
  </div>
}
