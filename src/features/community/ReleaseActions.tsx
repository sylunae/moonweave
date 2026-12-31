import { useEffect, useId, useRef, useState } from 'react'
import { Download, Play, TriangleAlert, Video } from 'lucide-react'
import { useI18n } from '@/app/i18n'
import { navigate } from '@/app/navigation'
import { GameButton } from '@/components/ui/game-controls'
import { communityCopy as copy } from '@/config/app'
import { usePhoneViewport } from '../playtest/usePlaytestViewport'
import { useChart } from '../chart/ChartProvider'
import { normalizeManagedChart } from '../chart/types'
import { usePlatform } from '../platform/PlatformProvider'
import releases from '@/shared/community.json'
import { loadRelease, releaseUrl } from './loadRelease'

const size = (bytes: number) => (bytes / 1e6).toFixed(1) + ' MB'

export function ReleaseActions({ id, downloaded }: { id: string; downloaded: boolean }) {
  const release = releases.find(item => item.id === id)!
  const api = useChart()
  const platform = usePlatform()
  const { language, text } = useI18n()
  const [video, setVideo] = useState(false)
  const phone = usePhoneViewport()
  const hintId = useId()
  const showHint = phone && video && !downloaded
  const [busy, setBusy] = useState(false)
  const pending = useRef<AbortController | null>(null)
  useEffect(() => () => pending.current?.abort(), [])

  async function run(play: boolean) {
    if (pending.current) return
    const controller = new AbortController()
    pending.current = controller
    setBusy(true)
    try {
      if (!play) {
        await api.importChart(false, { id, video })
        return
      }
      const result = await loadRelease(id, false, controller.signal)
      if (controller.signal.aborted) return
      const audio = result.assets.audio!
      const chart = normalizeManagedChart(result.chart)
      const backgroundUrl = releaseUrl(video ? id + '.mp4' : release.cover)
      chart.backgroundType = video ? 'video' : 'image'
      const audioUrl = URL.createObjectURL(new Blob([audio.data.slice().buffer], {
        type: audio.name.endsWith('.flac') ? 'audio/flac' : 'audio/mpeg',
      }))
      const mobileVideoUrl = video ? releaseUrl('mobile/' + id + '.mp4') : undefined
      platform.startOfficialPlay({ kind: 'official', chart, audioUrl, backgroundUrl, mobileVideoUrl, returnRoute: 'community' })
      navigate('playtest')
    } catch {
      if (!controller.signal.aborted) api.showToast(text('谱面加载失败，请重试', 'Could not load chart. Please retry.'))
    } finally {
      pending.current = null
      if (!controller.signal.aborted) setBusy(false)
    }
  }

  return <div className="community-actions" aria-busy={busy}>
    {release.videoBytes > 0 && <GameButton disabled={busy} aria-pressed={video} onClick={() => setVideo(!video)}>
      <Video />{text('背景视频', 'Video')} +{size(release.videoBytes)}
    </GameButton>}
    <GameButton aria-describedby={showHint ? hintId : undefined} disabled={busy || downloaded || !api.libraryReady} onClick={() => void run(false)}>
      <Download />{downloaded ? copy.saved[language] : copy.download[language] + ' · ' + size(release.bytes + (video ? release.videoBytes : 0))}
    </GameButton>
    <GameButton className="primary" disabled={busy} onClick={() => void run(true)}>
      <Play />{busy ? text('加载中…', 'Loading…') : text('游玩', 'Play')}
    </GameButton>
    {showHint && <div className="community-video-hint" id={hintId} role="status">
      <TriangleAlert size={15} aria-hidden />{copy.phoneVideoHint[language]}
    </div>}
  </div>
}
