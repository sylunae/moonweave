import type { BufferedPlaytestAudio } from '../playtest/bufferedAudio'

type Sample = {
  event: 'play' | 'seek' | 'pause' | 'frame'
  atMs: number
  chartMs: number
  offsetMs: number
  engine: 'web-audio' | 'pcm' | 'media'
  rate: number
  frameGapMs?: number
  mediaMs?: number
  seeking?: boolean
  clock?: ReturnType<BufferedPlaytestAudio['clockSample']>
}

// Keep only recent timing numbers in memory. Never include media, paths or note data.
export class EditorPlaybackTrace {
  private samples: Sample[] = []
  private lastFrame = 0
  private lastSample = 0
  private captureUntil = 0

  record(event: Sample['event'], chartMs: number, offsetMs: number, audio: HTMLAudioElement, output?: BufferedPlaytestAudio, pcm = false) {
    const atMs = performance.now()
    const frameGapMs = this.lastFrame ? atMs - this.lastFrame : undefined
    this.lastFrame = event === 'pause' ? 0 : atMs
    if (event === 'play' || event === 'seek') this.captureUntil = atMs + 400
    if (event === 'frame' && atMs > this.captureUntil && atMs - this.lastSample < 200 && (frameGapMs ?? 0) < 60) return
    this.lastSample = atMs
    const sample: Sample = {
      event, atMs, chartMs, offsetMs, frameGapMs,
      engine: output?.active ? 'web-audio' : pcm ? 'pcm' : 'media', rate: audio.playbackRate,
    }
    if (output?.active) sample.clock = output.clockSample()
    else {
      sample.mediaMs = audio.currentTime * 1000
      sample.seeking = audio.seeking
    }
    this.samples.push(sample)
    if (this.samples.length > 1200) this.samples.splice(0, 100)
  }

  download() {
    const blob = new Blob([JSON.stringify({ version: 1, samples: this.samples })], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'moonweave-editor-sync.json'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
}
