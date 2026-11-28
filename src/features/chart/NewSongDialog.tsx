import { useEffect, useRef, useState } from 'react'
import { FileAudio } from 'lucide-react'
import { useI18n } from '@/app/i18n'
import { Dialog, DialogContent, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import { GameButton } from '@/components/ui/game-controls'
import type { ChartInfoMedia } from '@/shared/electron'
import { isSongAudio, readLocalAudioDetails, songAudioAccept } from './localAudioDetails'
import { DEFAULT_CHART, type Chart } from './types'
import { YoutubeImportFields } from './YoutubeImportFields'

type SongImport = { chart: Chart; media: ChartInfoMedia }

export function NewSongDialog({ onClose, onSave }: {
  onClose(): void
  onSave(chart: Chart, media: ChartInfoMedia): Promise<boolean>
}) {
  const { text } = useI18n()
  const input = useRef<HTMLInputElement>(null)
  const live = useRef(false)
  const active = useRef(false)
  const [reading, setReading] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [retry, setRetry] = useState<SongImport>()
  const [error, setError] = useState('')
  const busy = reading || downloading || saving

  useEffect(() => {
    live.current = true
    return () => { live.current = false }
  }, [])

  const save = async (song: SongImport) => {
    if (!live.current || active.current) return
    active.current = true
    setSaving(true)
    setError('')
    setRetry(song)
    const saveError = text('曲目保存失败，请重试。', 'Could not save the song. Try again.')
    try {
      const saved = await onSave(song.chart, song.media)
      if (!live.current) return
      if (saved) onClose()
      else setError(saveError)
    } catch {
      if (live.current) setError(saveError)
    } finally {
      active.current = false
      if (live.current) setSaving(false)
    }
  }

  const chooseAudio = async (file: File) => {
    if (busy || active.current) return
    setRetry(undefined)
    if (!isSongAudio(file)) {
      setError(text('请选择受支持的音频文件。', 'Choose a supported audio file.'))
      return
    }
    setError('')
    setReading(true)
    const { embeddedCover, ...details } = await readLocalAudioDetails(file)
    if (!live.current) return
    setReading(false)
    await save({ chart: { ...DEFAULT_CHART, ...details }, media: { audio: file, ...(embeddedCover && { embeddedCover }) } })
  }

  return <Dialog open onOpenChange={open => { if (!open && !active.current) onClose() }}>
    <DialogContent className="library-dialog" aria-describedby={undefined} showCloseButton={!saving}>
      <DialogTitle>{text('新建曲目', 'New song')}</DialogTitle>
      <div className="new-song-sources" data-scroll-region>
        <input ref={input} hidden type="file" accept={songAudioAccept} onChange={event => {
          const file = event.currentTarget.files?.[0]
          event.currentTarget.value = ''
          if (file) void chooseAudio(file)
        }} />
        <GameButton type="button" disabled={busy} onClick={() => input.current?.click()}><FileAudio />{text('选择音频文件', 'Choose audio file')}</GameButton>
        <YoutubeImportFields disabled={reading || saving} onDownloading={setDownloading} onImported={(id, { title, artist, duration }) => {
          void save({ chart: { ...DEFAULT_CHART, title, artist, duration }, media: { youtubeImportId: id } })
        }} />
        {(reading || saving) && <small role="status">{reading ? text('正在读取音频信息…', 'Reading audio details…') : text('正在创建曲目…', 'Creating song…')}</small>}
        {error && <p role="alert">{error}</p>}
      </div>
      <DialogFooter>
        <GameButton type="button" disabled={saving} onClick={onClose}>{text('取消', 'Cancel')}</GameButton>
        {retry && error && <GameButton type="button" className="primary" disabled={busy} onClick={() => void save(retry)}>{text('重试保存', 'Retry save')}</GameButton>}
      </DialogFooter>
    </DialogContent>
  </Dialog>
}
