import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useSound } from './sound'

const PreviewContext = createContext<(active: boolean) => void>(() => {})

export function AppMusic({ active, children }: { active: boolean; children: ReactNode }) {
  const { enabled } = useSound()
  const [previewing, setPreviewing] = useState(false)
  useLobbyMusic(active && enabled && !previewing)
  return <PreviewContext.Provider value={setPreviewing}>{children}</PreviewContext.Provider>
}

export function useMusicPreview(previewing: boolean) {
  const setPreviewing = useContext(PreviewContext)
  useEffect(() => {
    if (!previewing) return
    setPreviewing(true)
    return () => setPreviewing(false)
  }, [previewing, setPreviewing])
}

function useLobbyMusic(enabled: boolean) {
  const player = useRef<AudioContext | null>(null)
  const loading = useRef<XMLHttpRequest | null>(null)

  useEffect(() => () => {
    loading.current?.abort()
    loading.current = null
    void player.current?.close()
    player.current = null
  }, [])

  useEffect(() => {
    if (!enabled || !window.AudioContext) return
    if (!player.current) {
      const context = new AudioContext()
      player.current = context
      // XHR also supports the packaged Electron renderer's relative file URL.
      const request = new XMLHttpRequest()
      loading.current = request
      request.onloadend = () => { loading.current = null }
      request.open('GET', 'assets/music/moonlit-grid.flac')
      request.responseType = 'arraybuffer'
      request.onload = async () => {
        if (player.current !== context) return
        try {
          const buffer = await context.decodeAudioData(request.response)
          if (player.current !== context) return
          const source = context.createBufferSource()
          source.buffer = buffer
          source.loop = true
          const gain = context.createGain()
          // Moonlit Grid plays at about -14 LUFS with 1.4 dB of peak headroom.
          gain.gain.value = 1.6
          source.connect(gain).connect(context.destination)
          source.start()
        } catch (error) {
          if (player.current === context) console.warn('Lobby music unavailable', error)
        }
      }
      request.send()
    }

    const context = player.current
    const resume = () => {
      if (!document.hidden && context.state === 'suspended') void context.resume()
    }
    const sync = () => {
      if (document.hidden) void context.suspend()
      else void context.resume()
    }
    sync()
    window.addEventListener('click', resume)
    window.addEventListener('keydown', resume)
    document.addEventListener('visibilitychange', sync)
    return () => {
      window.removeEventListener('click', resume)
      window.removeEventListener('keydown', resume)
      document.removeEventListener('visibilitychange', sync)
      if (context.state !== 'closed' && player.current === context) void context.suspend()
    }
  }, [enabled])
}
