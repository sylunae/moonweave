import { useState } from 'react'
import { useI18n } from '@/app/i18n'
import { usePreferences } from '@/app/preferences'
import { Slider } from '@/components/ui/slider'
import { hitSoundCopy } from '@/config/app'
import { maxHitVolume } from './hitVolume'

export function HitVolumeSlider({ onAdjust }: { onAdjust?: (volume: number) => void }) {
  const { preferences, setPreferences } = usePreferences()
  const { text } = useI18n()
  const label = text(hitSoundCopy.volume.zh, hitSoundCopy.volume.en)
  const [draft, setDraft] = useState<number | null>(null)
  const volume = draft ?? preferences.hitSoundVolume
  return <div className="flex shrink-0 flex-col gap-2 py-2 text-sm">
    <div className="flex items-center justify-between">
      <span>{label}</span><output className="tabular-nums">{volume}%</output>
    </div>
    <Slider thumbLabel={label} min={0} max={maxHitVolume} step={1} value={[volume]}
      onValueChange={([next]) => { setDraft(next); onAdjust?.(next) }}
      onPointerCancel={() => { setDraft(null); onAdjust?.(preferences.hitSoundVolume) }}
      onValueCommit={([hitSoundVolume]) => {
        setDraft(null)
        setPreferences(current => ({ ...current, hitSoundVolume }))
      }} />
  </div>
}
