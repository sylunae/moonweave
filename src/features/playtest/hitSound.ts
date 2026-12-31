import { defaultHitVolume, hitHeadroom, hitPeakCurve, normalizeHitVolume } from './hitVolume'
import type { HitSoundId } from '@/app/preferences'

const samples = import.meta.glob<string>('./hits/*.wav', { eager: true, query: '?inline', import: 'default' })

// Inline the short sample so Electron's file: renderer never has to fetch a local file.
export class HitSound {
  private context?: AudioContext
  private buffer?: AudioBuffer
  private output?: GainNode
  private volume = defaultHitVolume / 100

  private ready?: Promise<void>
  constructor(private readonly id: HitSoundId = 'A') {}

  setVolume(percent: number) {
    this.volume = normalizeHitVolume(percent) / 100
    if (this.output) this.output.gain.value = this.volume
  }

  unlock() {
    if (typeof AudioContext === 'undefined') return
    try {
      if (!this.context) {
        const context = new AudioContext({ latencyHint: 'interactive' })
        this.context = context
        this.output = context.createGain()
        this.output.gain.value = this.volume
        const limiter = context.createWaveShaper()
        limiter.curve = hitPeakCurve()
        this.output.connect(limiter)
        limiter.connect(context.destination)
        const sample = samples['./hits/' + this.id + '.wav']
        const bytes = Uint8Array.from(atob(sample.slice(sample.indexOf(',') + 1)), c => c.charCodeAt(0))
        this.ready = context.decodeAudioData(bytes.buffer).then(buffer => {
          if (this.context === context) this.buffer = buffer
        }).catch(() => undefined)
      }
      const resumed = this.context.state === 'running' ? undefined : this.context.resume()
      return Promise.all([this.ready, resumed]).catch(() => undefined)
    } catch { /* A device without Web Audio can still play the chart. */ }
  }

  async preview(burst: boolean) {
    await this.unlock()
    const now = this.context?.currentTime
    if (now === undefined) return
    for (const offset of burst ? [0, .25, .5, .75, .875, 1, 1.125, 1.25] : [0]) {
      this.play('tap', false, now + offset)
    }
  }

  play(kind: 'tap' | 'hold' | 'release', good = false, at = this.context?.currentTime ?? 0) {
    const ctx = this.context
    if (!ctx || !this.output || !this.buffer || ctx.state !== 'running') return
    const source = ctx.createBufferSource()
    const gain = ctx.createGain()
    source.buffer = this.buffer
    source.playbackRate.value = kind === 'release' ? 1.28 : kind === 'hold' ? .94 : 1
    gain.gain.value = (kind === 'release' ? .76 : good ? 1.1 : 1.65) * .45 / hitHeadroom
    source.connect(gain).connect(this.output)
    source.onended = () => { source.disconnect(); gain.disconnect() }
    source.start(at)
  }

  dispose() {
    this.output?.disconnect()
    this.output = undefined
    void this.context?.close().catch(() => undefined)
    this.ready = this.buffer = this.context = undefined
  }
}
