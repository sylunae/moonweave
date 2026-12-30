import { useI18n } from '@/app/i18n'
import { GameButton } from '@/components/ui/game-controls'
import { playtestRateLabel } from '@/config/app'

export const PLAYBACK_RATES = [0.5, 0.75, 1] as const

export function PlaytestRate({ value, onChange }: { value: number; onChange(rate: number): void }) {
  const { text } = useI18n()
  const label = text(playtestRateLabel.zh, playtestRateLabel.en)
  return <div className="playtest-rate">
    <strong>{label}</strong>
    <div className="playback-rate" role="group" aria-label={label}>
      {PLAYBACK_RATES.map(rate => <GameButton key={rate} size="sm" aria-pressed={value === rate}
        onClick={() => onChange(rate)}>{rate}×</GameButton>)}
    </div>
  </div>
}
