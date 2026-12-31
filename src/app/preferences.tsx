import { defaultHitVolume, normalizeHitVolume } from '@/features/playtest/hitVolume'
import { setFrameRateLimit, type FrameRateLimit } from './frameRate'
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { accessibleForeground, defaultThemePalettes, normalizeThemePalettes, themeColorFields, themeCssVariables, type ThemePalettes } from './theme'
import { defaultThemeMode, documentLanguage, getStartupLanguage, PREFERENCES_STORAGE_KEY, readStoredPreferences, resolveTheme, type Language, type ThemeMode } from './startupPreferences'

export type { Language, ThemeMode } from './startupPreferences'
export type TimingWindow = 'strict' | 'standard' | 'relaxed'

export const hitSoundIds = ['A', 'B', 'E', 'G'] as const
export type HitSoundId = typeof hitSoundIds[number]

export interface Preferences {
  playOffsetMs: number
  hitSoundVolume: number
  hitSound: HitSoundId
  schemaVersion: 0 | 1
  frameRateLimit: FrameRateLimit
  language: Language
  theme: ThemeMode
  sidebarWidth: number
  sidebarCollapsed: boolean
  reduceMotion: boolean
  playKeys: string[]
  noteScrollSpeed: number
  trackBackgroundBlur: boolean // Keep the saved key for the track background dimming switch.
  playbackRate: number
  playtestPlaybackRate: number
  autoTrackMode: boolean
  trackMode: 'tilted' | 'vertical'
  laneTilt: number
  timingWindow: TimingWindow
  judgmentDisplay: 'lane' | 'center'
  judgmentLineHeight: number
  editorLaneWidthPx: number
  themePalettes: ThemePalettes
  particleAppearanceId: string | null
}

const EARLY_ACCESS_STORAGE_KEY = 'moonweave.early-access-shown'
export const SIDEBAR_MIN = 220
export const SIDEBAR_MAX = 440
export const SIDEBAR_COLLAPSED = 70
export const SIDEBAR_COLLAPSE_THRESHOLD = 176
export const EDITOR_LANE_WIDTH = { min: 240, max: 960, default: 640, step: 4 } as const

export const defaultPreferences: Preferences = {
  schemaVersion: 1,
  frameRateLimit: 'unlimited',
  language: 'zh',
  theme: defaultThemeMode,
  sidebarWidth: 252,
  sidebarCollapsed: false,
  reduceMotion: false,
  playOffsetMs: 0,
  hitSoundVolume: defaultHitVolume,
  hitSound: 'A',
  playKeys: ['D', 'F', 'J', 'K'],
  noteScrollSpeed: 8,
  trackBackgroundBlur: true,
  playbackRate: 1,
  playtestPlaybackRate: 1,
  autoTrackMode: true,
  trackMode: 'vertical',
  laneTilt: 45,
  timingWindow: 'standard',
  judgmentDisplay: 'center',
  judgmentLineHeight: 200,
  editorLaneWidthPx: EDITOR_LANE_WIDTH.default,
  themePalettes: defaultThemePalettes,
  particleAppearanceId: null,
}

export function normalizePreferences(input: unknown): Preferences {
  if (!input || typeof input !== 'object') return defaultPreferences
  const value = input as Partial<Preferences>
  const theme = value.theme === 'light' || value.theme === 'dark' || value.theme === 'system' ? value.theme : defaultPreferences.theme
  const frameRateLimit = value.frameRateLimit === 60 || value.frameRateLimit === 120 || value.frameRateLimit === 'unlimited'
    ? value.frameRateLimit
    : defaultPreferences.frameRateLimit
  const language = value.language === 'en' ? 'en' : 'zh'
  const sidebarWidth = typeof value.sidebarWidth === 'number' && Number.isFinite(value.sidebarWidth)
    ? Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, value.sidebarWidth))
    : defaultPreferences.sidebarWidth
  const playKeys = Array.isArray(value.playKeys) && value.playKeys.length === 4
    ? value.playKeys.map((key, index) => typeof key === 'string' && key ? key.slice(-1).toUpperCase() : defaultPreferences.playKeys[index])
    : defaultPreferences.playKeys
  const noteScrollSpeed = typeof value.noteScrollSpeed === 'number' && Number.isFinite(value.noteScrollSpeed)
    ? Math.min(12, Math.max(4, value.noteScrollSpeed))
    : defaultPreferences.noteScrollSpeed
  const validRate = (rate: unknown, fallback: number) => rate === 0.5 || rate === 0.75 || rate === 1 ? rate : fallback
  const laneTilt = typeof value.laneTilt === 'number' && Number.isFinite(value.laneTilt)
    ? Math.min(45, Math.max(0, value.laneTilt))
    : defaultPreferences.laneTilt
  const timingWindow = value.timingWindow === 'strict' || value.timingWindow === 'relaxed' || value.timingWindow === 'standard'
    ? value.timingWindow
    : defaultPreferences.timingWindow
  const judgmentLineHeight = typeof value.judgmentLineHeight === 'number' && Number.isFinite(value.judgmentLineHeight)
    ? Math.min(360, Math.max(100, value.judgmentLineHeight))
    : defaultPreferences.judgmentLineHeight
  // Legacy percentages had no saved viewport. Use a stable 560px reference (75% = 420px).
  const legacy = (input as { editorLaneWidthPercent?: unknown }).editorLaneWidthPercent
  const width = typeof value.editorLaneWidthPx === 'number' && Number.isFinite(value.editorLaneWidthPx)
    ? value.editorLaneWidthPx
    : typeof legacy === 'number' && Number.isFinite(legacy)
      ? Math.min(100, Math.max(50, legacy)) * 5.6
      : EDITOR_LANE_WIDTH.default
  const editorLaneWidthPx = Math.min(EDITOR_LANE_WIDTH.max, Math.max(EDITOR_LANE_WIDTH.min, Math.round(width / EDITOR_LANE_WIDTH.step) * EDITOR_LANE_WIDTH.step))
  return {
    schemaVersion: value.schemaVersion === 1 ? 1 : 0,
    frameRateLimit,
    language,
    theme,
    sidebarWidth,
    sidebarCollapsed: Boolean(value.sidebarCollapsed),
    reduceMotion: Boolean(value.reduceMotion),
    playOffsetMs: typeof value.playOffsetMs === 'number' && Number.isFinite(value.playOffsetMs)
      ? Math.round(Math.max(-500, Math.min(500, value.playOffsetMs))) : 0,
    hitSoundVolume: normalizeHitVolume(value.hitSoundVolume),
    hitSound: hitSoundIds.find(id => id === value.hitSound) ?? defaultPreferences.hitSound,
    playKeys,
    noteScrollSpeed,
    trackBackgroundBlur: typeof value.trackBackgroundBlur === 'boolean' ? value.trackBackgroundBlur : defaultPreferences.trackBackgroundBlur,
    playbackRate: validRate(value.playbackRate, defaultPreferences.playbackRate),
    playtestPlaybackRate: validRate(value.playtestPlaybackRate, defaultPreferences.playtestPlaybackRate),
    autoTrackMode: typeof value.autoTrackMode === 'boolean' ? value.autoTrackMode : defaultPreferences.autoTrackMode,
    trackMode: value.trackMode === 'tilted' ? 'tilted' : defaultPreferences.trackMode,
    laneTilt,
    timingWindow,
    judgmentDisplay: value.judgmentDisplay === 'lane' ? 'lane' : defaultPreferences.judgmentDisplay,
    judgmentLineHeight,
    editorLaneWidthPx,
    themePalettes: normalizeThemePalettes(value.themePalettes),
    particleAppearanceId: typeof value.particleAppearanceId === 'string' && value.particleAppearanceId.length <= 64
      ? value.particleAppearanceId : null,
  }
}

export function migrateLegacyChartPreferences(current: Preferences, input: unknown): Preferences {
  if (current.schemaVersion >= 1) return current
  const chart = input && typeof input === 'object' ? input as { settings?: unknown } : {}
  const settings = chart.settings && typeof chart.settings === 'object'
    ? chart.settings as { keys?: unknown; scrollSpeed?: unknown; laneTilt?: unknown; timingWindow?: unknown }
    : {}
  return normalizePreferences({
    ...current,
    schemaVersion: 1,
    playKeys: settings.keys ?? current.playKeys,
    noteScrollSpeed: settings.scrollSpeed ?? current.noteScrollSpeed,
    laneTilt: settings.laneTilt ?? current.laneTilt,
    timingWindow: settings.timingWindow ?? current.timingWindow,
  })
}

function loadPreferences(): Preferences {
  const stored = readStoredPreferences()
  const language = getStartupLanguage(stored?.language)
  return stored ? normalizePreferences({ ...stored, language }) : { ...defaultPreferences, language }
}

export async function claimEarlyAccessNotice(): Promise<boolean> {
  const alreadyVisited = () => localStorage.getItem(EARLY_ACCESS_STORAGE_KEY) !== null || localStorage.getItem(PREFERENCES_STORAGE_KEY) !== null
  const claim = () => {
    try {
      if (alreadyVisited()) return false
      localStorage.setItem(EARLY_ACCESS_STORAGE_KEY, '1')
      return true
    } catch {
      return false
    }
  }

  try {
    if (alreadyVisited()) return false
    // Serialize simultaneous first visits from tabs that share this storage.
    if (navigator.locks) return await navigator.locks.request(EARLY_ACCESS_STORAGE_KEY, claim)
  } catch {
    return claim()
  }
  return claim()
}

interface PreferencesContextValue {
  preferences: Preferences
  setPreferences: (next: Preferences | ((current: Preferences) => Preferences)) => void
  resetPreferences: () => void
}

const PreferencesContext = createContext<PreferencesContextValue | null>(null)

export function PreferencesProvider({ children }: { children: React.ReactNode }) {
  const [preferences, setPreferencesState] = useState(loadPreferences)
  const setPreferences = useCallback((next: Preferences | ((current: Preferences) => Preferences)) => {
    setPreferencesState((current) => normalizePreferences(typeof next === 'function' ? next(current) : next))
  }, [])
  const resetPreferences = useCallback(() => setPreferencesState({ ...defaultPreferences, language: getStartupLanguage() }), [])

  useEffect(() => {
    try { localStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(preferences)) }
    catch { /* Keep preferences available for the current session. */ }
  }, [preferences])

  useEffect(() => {
    document.documentElement.lang = documentLanguage(preferences.language)
  }, [preferences.language])

  useEffect(() => {
    setFrameRateLimit(preferences.frameRateLimit)
  }, [preferences.frameRateLimit])

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const theme = resolveTheme(preferences.theme, media.matches)
      const themeChanged = document.documentElement.dataset.theme !== theme
      document.documentElement.dataset.theme = theme
      document.documentElement.classList.toggle('dark', theme === 'dark')
      document.documentElement.dataset.reduceMotion = preferences.reduceMotion ? 'true' : 'false'
      const palette = preferences.themePalettes[theme]
      themeColorFields.forEach(({ key }) => document.documentElement.style.setProperty(themeCssVariables[key], palette[key]))
      document.documentElement.style.setProperty('--brand-foreground', accessibleForeground(palette.brand, palette.accentDeep))
      document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.setAttribute('content', palette.bg)
      if (themeChanged) void window.sylunae?.system.setTitlebarTheme(theme)
    }
    apply()
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [preferences.theme, preferences.reduceMotion, preferences.themePalettes])

  const value = useMemo(() => ({ preferences, setPreferences, resetPreferences }), [preferences, setPreferences, resetPreferences])
  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>
}

export function usePreferences() {
  const value = useContext(PreferencesContext)
  if (!value) throw new Error('usePreferences must be used inside PreferencesProvider')
  return value
}
