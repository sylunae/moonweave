import { useI18n } from '@/app/i18n'
import { Input } from '@/components/ui/input'
import type { ChartTrack } from './types'

type TrackField = 'difficultyName' | 'level'

export function ChartTrackFields({ track, onCommit }: {
  track: Pick<ChartTrack, TrackField>
  onCommit?(field: TrackField, value: string | undefined): void
}) {
  const { text } = useI18n()
  const fields: [TrackField, string][] = [
    ['difficultyName', text('难度名（可选）', 'Difficulty name (optional)')],
    ['level', text('分级（可选）', 'Level (optional)')],
  ]
  return <>{fields.map(([field, label]) => <label key={field}>{label}
    <Input name={field} defaultValue={track[field]} maxLength={100} onBlur={onCommit && (event => {
      const value = event.currentTarget.value.trim()
      event.currentTarget.value = value
      onCommit(field, value || undefined)
    })} onKeyDown={onCommit && (event => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) event.currentTarget.blur() })} />
  </label>)}</>
}
