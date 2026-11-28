import { embeddedCoverExtension, embeddedCoverLimit } from '@/shared/embeddedCover'
import { DEFAULT_CHART } from './types'

export const songAudioAccept = '.mp3,.wav,.ogg,.m4a,.flac'
export const isSongAudio = (file: File) => file.size > 0 && /\.(mp3|wav|ogg|m4a|flac)$/i.test(file.name)

export async function readLocalAudioDetails(file: File) {
  const fallbackTitle = file.name.replace(/\.[^.]+$/, '').trim() || file.name
  const fallback = { title: fallbackTitle.slice(0, 100), artist: '', bpm: DEFAULT_CHART.bpm, duration: DEFAULT_CHART.duration }
  try {
    const { parseBlob } = await import('music-metadata')
    const { common, format } = await parseBlob(file, { maxMemoryAllocation: embeddedCoverLimit * 2, maxMetadataEntries: 1000 })
    const embeddedCover = common.picture?.find(picture => embeddedCoverExtension(picture.data))?.data
    return {
      title: common.title?.trim().slice(0, 100) || fallback.title,
      artist: (common.artist?.trim() || common.albumArtist?.trim() || '').slice(0, 100),
      bpm: common.bpm !== undefined && common.bpm >= 20 && common.bpm <= 400 ? common.bpm : fallback.bpm,
      duration: format.duration && Number.isFinite(format.duration) && format.duration > 0 ? format.duration * 1000 : fallback.duration,
      embeddedCover,
    }
  } catch {
    return { ...fallback, embeddedCover: undefined }
  }
}
