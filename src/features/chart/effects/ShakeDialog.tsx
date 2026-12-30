import { useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowLeftRight, ArrowUp, Copy, RotateCcw, Trash2, Vibrate } from 'lucide-react'
import { useI18n } from '@/app/i18n'
import { usePreferences } from '@/app/preferences'
import { shakeCopy } from '@/config/app'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Slider } from '@/components/ui/slider'
import { shakeOffset, shakeTransform, type TrackShake } from './trackShake'

const icons = { kick: ArrowDown, bounce: ArrowUp, sway: ArrowLeftRight, rattle: Vibrate }

export function ShakeDialog({ initial, beat, existing, onClose, onSave, onDelete }: {
  initial: TrackShake
  beat: string
  existing: boolean
  onClose(): void
  onSave(event: TrackShake, copy: boolean): void
  onDelete(): void
}) {
  const { text } = useI18n()
  const { preferences } = usePreferences()
  const [draft, setDraft] = useState(initial)
  const [replay, setReplay] = useState(0)
  const preview = useRef<HTMLDivElement>(null)
  const dirty = !existing || draft.strength !== initial.strength || draft.preset !== initial.preset
  const strength = text('震动强度', 'Shake strength')
  useEffect(() => {
    const node = preview.current
    if (!node || preferences.reduceMotion) return
    let frame = 0
    let start: number | undefined
    const draw = (now: number) => {
      start ??= now
      const offset = shakeOffset(draft.preset, draft.strength, now - start)
      node.style.transform = shakeTransform(offset)
      if (offset) frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => { cancelAnimationFrame(frame); node.style.transform = '' }
  }, [draft.preset, draft.strength, replay, preferences.reduceMotion])
  return <Dialog open onOpenChange={open => { if (!open) onClose() }}>
    <DialogContent className="shake-dialog" onKeyDown={event => {
      if (!event.ctrlKey && !event.metaKey) return
      const key = event.key.toLowerCase()
      if (key === 's' || key === 'enter' || (key === 'c' && !dirty)) {
        event.preventDefault()
        event.stopPropagation()
        onSave(draft, key === 'c')
      }
    }}>
      <DialogHeader>
        <DialogTitle>{text(...shakeCopy.title)}</DialogTitle>
        <DialogDescription>{text('第 ' + beat + ' 拍', 'Beat ' + beat)}</DialogDescription>
      </DialogHeader>
      <div className="shake-preview">
        <div ref={preview} aria-hidden="true"><i /><i /><i /><i /></div>
        <Button size="sm" variant="outline" disabled={preferences.reduceMotion} onClick={() => setReplay(value => value + 1)}>
          <RotateCcw />{preferences.reduceMotion ? text('已减少动态效果', 'Reduced motion') : text('重播', 'Replay')}
        </Button>
      </div>
      <div className="shake-presets">
        {(Object.keys(icons) as TrackShake['preset'][]).map(preset => {
          const Icon = icons[preset]
          const label = shakeCopy.presets[preset]
          const active = preset === draft.preset
          return <Button key={preset} variant={active ? 'default' : 'outline'} aria-pressed={active}
            onClick={() => { setDraft({ ...draft, preset }); setReplay(value => value + 1) }}>
            <Icon />{text(label[0], label[1])}
          </Button>
        })}
      </div>
      <div className="shake-strength"><strong>{strength}</strong><output>{draft.strength}%</output></div>
      <Slider thumbLabel={strength} min={1} max={100} step={1} value={[draft.strength]}
        onValueChange={([strength]) => setDraft({ ...draft, strength })} />
      <div className="effect-multiplier-presets">
        {[25, 50, 75, 100].map(strength => <Button key={strength} size="sm" variant={draft.strength === strength ? 'default' : 'outline'}
          onClick={() => setDraft({ ...draft, strength })}>{strength}%</Button>)}
      </div>
      <DialogFooter>
        {existing && <Button variant="destructive" size="icon" aria-label={text('删除震动', 'Delete shake')} onClick={onDelete}><Trash2 /></Button>}
        <Button variant="outline" onClick={onClose}>{text('取消', 'Cancel')}</Button>
        <Button variant="outline" onClick={() => onSave(draft, true)}><Copy />{dirty ? text('保存并复制', 'Save & copy') : text('复制震动', 'Copy shake')}</Button>
        <Button disabled={!dirty} onClick={() => onSave(draft, false)}>{text('保存', 'Save')}</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
}
