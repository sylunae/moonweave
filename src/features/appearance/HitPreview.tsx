import { useEffect, useRef, useState } from 'react'
import { createHitPass } from '../playtest/hitPass'
import { playtestColors } from '../playtest/playtestColors'
import { normalizeLaneTilt } from '../playtest/playtestGeometry'
import { defaultHoldSprite, defaultTapSprite, ParticleSprite } from './ParticleSprite'

export function HitPreview({ hold, reduced, tilt }: { hold: boolean; reduced: boolean; tilt: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [fallback, setFallback] = useState(false)
  useEffect(() => {
    const canvas = ref.current
    const gl = canvas?.getContext('webgl2', { alpha: false, depth: false })
    if (!canvas || !gl) { setFallback(true); return }
    const color = playtestColors(canvas)
    const pass = createHitPass(gl, normalizeLaneTilt(tilt), true, color('playNoteCyan'), color('playNotePurple'))
    if (!pass) { setFallback(true); return }
    gl.enable(gl.BLEND)
    const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    let frame = 0
    let last = -Infinity
    let finished = false
    const draw = (now: number) => {
      if (now - last >= (hold ? 1550 : 820)) {
        last = now
        finished = false
        pass.hits.hit(1, hold, false, now)
        pass.hits.sustain(hold ? 2 : 0, now)
      } else if (hold && !finished && now-last > 1080) {
        pass.hits.finish(1, now)
        finished = true
      }
      gl.clear(gl.COLOR_BUFFER_BIT)
      pass.draw(now, .55, .55, .5)
      if (!pass.hits.reduced) frame = requestAnimationFrame(draw)
    }
    const start = () => {
      cancelAnimationFrame(frame)
      pass.hits.reset()
      last = -Infinity
      pass.hits.reduced = reduced || Boolean(motion?.matches)
      draw(performance.now())
    }
    start()
    motion?.addEventListener?.('change', start)
    return () => {
      motion?.removeEventListener?.('change', start)
      cancelAnimationFrame(frame)
      pass.destroy()
    }
  }, [hold, reduced, tilt])
  return fallback
    ? <ParticleSprite className="particle-appearance-sample" defaultSrc={hold ? defaultHoldSprite : defaultTapSprite} loop reduceMotion={reduced} />
    : <canvas ref={ref} className="particle-appearance-sample rounded-md" style={{ animation: 'none' }} width={168} height={168} aria-hidden />
}
