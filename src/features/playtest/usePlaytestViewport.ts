import { useSyncExternalStore } from 'react'
import type { Preferences } from '@/app/preferences'
import { resolvePlaytestTrackLayout } from './playtestGeometry'

const PORTRAIT = '(orientation: portrait)'
const PHONE = '(pointer: coarse) and (max-height: 540px), (pointer: coarse) and (max-width: 540px)'
const MOBILE_WEB = '(pointer: coarse), (max-width: 760px), (max-height: 540px) and (max-width: 1024px)'

function subscribeTo(query: string) {
  return (onChange: () => void) => {
    const media = window.matchMedia?.(query)
    media?.addEventListener('change', onChange)
    return () => media?.removeEventListener('change', onChange)
  }
}

const subscribePortrait = subscribeTo(PORTRAIT)
const subscribeMobile = subscribeTo(MOBILE_WEB)
const subscribePhone = subscribeTo(PHONE)

export function usePhoneViewport() {
  return useSyncExternalStore(subscribePhone, () => !window.sylunae && !!window.matchMedia?.(PHONE).matches)
}

export function usePlaytestViewport({ autoTrackMode, trackMode }: Pick<Preferences, 'autoTrackMode' | 'trackMode'>) {
  const portrait = useSyncExternalStore(subscribePortrait, () => window.matchMedia?.(PORTRAIT).matches ?? window.innerHeight >= window.innerWidth)
  const mobileWeb = useSyncExternalStore(subscribeMobile, () => !window.sylunae && !!window.matchMedia?.(MOBILE_WEB).matches)
  const phone = usePhoneViewport()
  const trackLayout = resolvePlaytestTrackLayout(portrait, phone, autoTrackMode ? 'auto' : trackMode)
  return { portrait, mobileWeb, phone, trackLayout }
}
