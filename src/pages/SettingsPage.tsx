import { OffsetSettings } from '@/features/playtest/OffsetSettings'
import { HitVolumeSlider } from '@/features/playtest/HitVolumeSlider'
import { HitSound } from '@/features/playtest/hitSound'
import { Volume2, ArrowLeft, Gamepad2, Gauge, Languages, Laptop, Moon, Palette, RotateCcw, Sun, Timer } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useI18n } from '@/app/i18n'
import { hitSoundIds, usePreferences, type ThemeMode, type TimingWindow } from '@/app/preferences'
import { hitSoundCopy, earlyAccessCopy, playSettingsCopy, settingsCopy, settingsModules } from '@/config/app'
import { ParticleAppearanceSettings } from '@/features/appearance/ParticleAppearanceSettings'
import { usePlaytestViewport } from '@/features/playtest/usePlaytestViewport'
import { AppScreen } from '@/components/layout/AppScreen'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'

function HitSoundSettings() {
  const { language } = useI18n()
  const { preferences, setPreferences } = usePreferences()
  const preview = useRef<HitSound | null>(null)
  const stop = () => { preview.current?.dispose(); preview.current = null }
  useEffect(() => stop, [])
  const audition = (burst: boolean) => {
    stop()
    preview.current = new HitSound(preferences.hitSound)
    preview.current.setVolume(preferences.hitSoundVolume)
    void preview.current.preview(burst)
  }
  const title = hitSoundCopy.title[language]
  return <section className="settings-pane">
    <div className="settings-title"><span><Volume2 size={18} /></span><h3>{title}</h3></div>
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <Select value={preferences.hitSound} onValueChange={value => {
        const hitSound = hitSoundIds.find(id => id === value)
        if (!hitSound) return
        stop()
        setPreferences(current => ({ ...current, hitSound }))
      }}>
        <SelectTrigger aria-label={title} className="min-w-40 flex-1"><SelectValue /></SelectTrigger>
        <SelectContent position="popper">
          {hitSoundIds.map(id => <SelectItem key={id} value={id}>{hitSoundCopy.names[id][language]}</SelectItem>)}
        </SelectContent>
      </Select>
      <Button data-sound="none" variant="outline" onClick={() => audition(false)}>{hitSoundCopy.single[language]}</Button>
      <Button data-sound="none" variant="outline" onClick={() => audition(true)}>{hitSoundCopy.burst[language]}</Button>
    </div>
    <HitVolumeSlider onAdjust={volume => preview.current?.setVolume(volume)} />
  </section>
}

type ModuleId = keyof typeof settingsModules
const moduleIds = Object.keys(settingsModules) as ModuleId[]

function SettingsModule({ id, children }: { id: ModuleId; children: ReactNode }) {
  const { language } = useI18n()
  return <section id={`settings-module-${id}`} aria-labelledby={`settings-heading-${id}`} className="settings-module">
    <h2 id={`settings-heading-${id}`}>{settingsModules[id].label[language]}</h2>
    {children}
  </section>
}

function PlaySettingSlider({ label, description, min, max, step, value, unit, onCommit }: {
  label: string
  description: string
  min: number
  max: number
  step?: number
  value: number
  unit?: string
  onCommit: (value: number) => void
}) {
  const [draft, setDraft] = useState<number | null>(null)
  useEffect(() => setDraft(null), [value])
  const displayedValue = draft ?? value
  return <label className="slider-setting">
    <span><strong>{label}</strong><small>{description}</small></span>
    <div>
      <Slider aria-label={label} min={min} max={max} step={step} value={[displayedValue]}
        onValueChange={([next]) => setDraft(next)} onValueCommit={([next]) => onCommit(next)}
        onPointerCancel={() => setDraft(null)} />
      <output>{displayedValue}{unit}</output>
    </div>
  </label>
}

export default function SettingsPage({ onBackToPlay }: { onBackToPlay?: () => void }) {
  const initialModule = onBackToPlay ? 'play' : 'general'
  const [currentModule, setCurrentModule] = useState<ModuleId>(initialModule)
  const scrollRegion = useRef<HTMLDivElement>(null)
  const jumpPosition = useRef<number | null>(null)
  const jumpToModule = useCallback((id: ModuleId) => {
    const region = scrollRegion.current
    const section = region?.querySelector<HTMLElement>(`#settings-module-${id}`)
    if (!region || !section) return
    region.scrollTop = section.offsetTop
    jumpPosition.current = region.scrollTop
    setCurrentModule(id)
  }, [])

  useLayoutEffect(() => {
    jumpToModule(initialModule)
  }, [initialModule, jumpToModule])

  const updateCurrentModule = (region: HTMLDivElement) => {
    const { scrollTop, scrollHeight, clientHeight } = region
    if (jumpPosition.current !== null && Math.abs(jumpPosition.current - scrollTop) < 1) return
    jumpPosition.current = null
    if (scrollTop > 0 && scrollTop + clientHeight >= scrollHeight - 1) {
      setCurrentModule('about')
      return
    }

    let visibleModule: ModuleId = 'general'
    for (const id of moduleIds) {
      const section = region.querySelector<HTMLElement>(`#settings-module-${id}`)
      if (section && section.offsetTop <= scrollTop + 1) visibleModule = id
    }
    setCurrentModule(visibleModule)
  }

  const { preferences, setPreferences, resetPreferences } = usePreferences()
  const { language, text } = useI18n()
  const { trackLayout } = usePlaytestViewport(preferences)
  const autoTrackLabel = text(playSettingsCopy.autoTrackMode.zh, playSettingsCopy.autoTrackMode.en)
  const trackModeLabel = text(playSettingsCopy.trackMode.zh, playSettingsCopy.trackMode.en)
  const trackBackgroundDimmingLabel = text(playSettingsCopy.trackBackgroundDimming.zh, playSettingsCopy.trackBackgroundDimming.en)
  const judgmentDisplayLabel = text(playSettingsCopy.judgmentDisplay.zh, playSettingsCopy.judgmentDisplay.en)
  const themeOptions: Array<{ value: ThemeMode; label: string; icon: typeof Laptop }> = [
    { value: 'system', label: text('跟随系统', 'System'), icon: Laptop },
    { value: 'light', label: text('浅色', 'Light'), icon: Sun },
    { value: 'dark', label: text('深色', 'Dark'), icon: Moon },
  ]
  const timingOptions: Array<{ value: TimingWindow; label: string }> = [
    { value: 'strict', label: text('严格', 'Strict') }, { value: 'standard', label: text('标准', 'Standard') }, { value: 'relaxed', label: text('宽松', 'Relaxed') },
  ]

  return <AppScreen className="settings-page" aria-labelledby="settings-title">
    <header className="settings-page-header">
      <h1 id="settings-title">{settingsCopy.title[language]}</h1>
      {onBackToPlay && <Button autoFocus variant="outline" onClick={onBackToPlay}><ArrowLeft />{settingsCopy.backToPlay[language]}</Button>}
    </header>
    <nav className="settings-modules" aria-label={settingsCopy.modules[language]}>
      {moduleIds.map((id) => {
        const { label, icon: Icon } = settingsModules[id]
        return <Button key={id} variant="ghost" aria-controls={`settings-module-${id}`}
          aria-current={id === currentModule ? 'location' : undefined} onClick={() => jumpToModule(id)}>
          <Icon aria-hidden />{label[language]}
        </Button>
      })}
    </nav>
    <div className="settings-content" ref={scrollRegion} data-scroll-region role="region" aria-label={settingsCopy.title[language]}
      tabIndex={0} onScroll={(event) => updateCurrentModule(event.currentTarget)}>
      <SettingsModule id="general">
        <section className="settings-pane setting-row">
          <h3 className="settings-row-heading"><Languages size={18} aria-hidden />{earlyAccessCopy.language[language]}</h3>
          <Select value={language} onValueChange={(next) => {
            if (next === 'zh' || next === 'en') setPreferences((current) => ({ ...current, language: next }))
          }}>
            <SelectTrigger aria-label={earlyAccessCopy.language[language]}><SelectValue /></SelectTrigger>
            <SelectContent position="popper" align="end">
              <SelectItem value="zh"><span lang="zh-CN">简体中文</span></SelectItem>
              <SelectItem value="en"><span lang="en">English</span></SelectItem>
            </SelectContent>
          </Select>
        </section>
        <section className="settings-pane">
          <div className="settings-title"><span><Gauge size={18} /></span><div>
            <h3>{settingsCopy.frameRate[language]}</h3>
            <p>{settingsCopy.frameRateDescription[language]}</p>
          </div></div>
          <Select value={String(preferences.frameRateLimit)} onValueChange={value => {
            if (value === '60') setPreferences(current => ({ ...current, frameRateLimit: 60 }))
            else if (value === '120') setPreferences(current => ({ ...current, frameRateLimit: 120 }))
            else if (value === 'unlimited') setPreferences(current => ({ ...current, frameRateLimit: 'unlimited' }))
          }}>
            <SelectTrigger aria-label={settingsCopy.frameRate[language]}><SelectValue /></SelectTrigger>
            <SelectContent position="popper" align="end">
              <SelectItem value="60">{settingsCopy.frameRateOptions[60][language]}</SelectItem>
              <SelectItem value="120">{settingsCopy.frameRateOptions[120][language]}</SelectItem>
              <SelectItem value="unlimited">{settingsCopy.frameRateOptions.unlimited[language]}</SelectItem>
            </SelectContent>
          </Select>
        </section>
        <Button variant="outline" onClick={resetPreferences}><RotateCcw />{text('恢复默认设置', 'Restore defaults')}</Button>
      </SettingsModule>
      <SettingsModule id="appearance">
        <section className="settings-pane"><div className="settings-title"><span><Palette size={18} /></span><div><h3>{text('页面主题', 'Theme')}</h3></div></div><div className="theme-options">{themeOptions.map(({ value, label, icon: Icon }) => <button key={value} className={preferences.theme === value ? 'active' : ''} aria-pressed={preferences.theme === value} onClick={() => setPreferences((current) => ({ ...current, theme: value }))}><Icon size={20} /><span>{label}</span></button>)}</div></section>
        <ParticleAppearanceSettings />
        <section className="settings-pane setting-row"><div><strong>{text('减少动态效果', 'Reduce motion')}</strong><p>{text('关闭非必要动效，仍保留必要的状态反馈。', 'Disable nonessential animation while preserving useful state feedback.')}</p></div><Switch checked={preferences.reduceMotion} onCheckedChange={(checked) => setPreferences((current) => ({ ...current, reduceMotion: checked }))} aria-label={text('减少动态效果', 'Reduce motion')} /></section>
      </SettingsModule>
      <SettingsModule id="play">
        <OffsetSettings />
        <HitSoundSettings />
        <section className="settings-pane">
          <div className="settings-title"><span><Gamepad2 size={18} /></span><div><h3>{text('按键设置', 'Key bindings')}</h3><p>{text('设置四条轨道在试玩时使用的按键。', 'Choose the keys used for the four lanes during playtesting.')}</p></div></div>
          <div className="key-inputs">{preferences.playKeys.map((key, index) => <Input key={index} value={key} maxLength={1} aria-label={text(`轨道 ${index + 1} 按键`, `Lane ${index + 1} key`)} onChange={(event) => { const playKeys = [...preferences.playKeys]; playKeys[index] = event.target.value.slice(-1).toUpperCase(); setPreferences((current) => ({ ...current, playKeys })) }} />)}</div>
        </section>
        <section className="settings-pane play-settings-pane">
          <div className="settings-title"><span><Gauge size={18} /></span><div><h3>{text('轨道与音符', 'Track and notes')}</h3></div></div>
          <PlaySettingSlider label={text('音符下落速度', 'Note scroll speed')} description={text('控制游玩时音符的视觉速度', 'Controls the visual speed of notes during play')}
            min={4} max={12} step={.5} value={preferences.noteScrollSpeed} onCommit={(noteScrollSpeed) => setPreferences((current) => ({ ...current, noteScrollSpeed }))} />
          <div className="setting-row">
            <div><strong>{autoTrackLabel}</strong><p>{text(playSettingsCopy.autoTrackHint.zh, playSettingsCopy.autoTrackHint.en)}</p></div>
            <Switch aria-label={autoTrackLabel} checked={preferences.autoTrackMode}
              onCheckedChange={(autoTrackMode) => setPreferences((current) => ({ ...current, autoTrackMode }))} />
          </div>
          {!preferences.autoTrackMode && <div className="config-block">
            <span>{trackModeLabel}</span>
            <Select value={preferences.trackMode} onValueChange={(trackMode) => {
              if (trackMode === 'tilted' || trackMode === 'vertical') setPreferences((current) => ({ ...current, trackMode }))
            }}>
              <SelectTrigger aria-label={trackModeLabel}><SelectValue /></SelectTrigger>
              <SelectContent position="popper" align="start">
                <SelectItem value="tilted">{text(playSettingsCopy.tiltedTrack.zh, playSettingsCopy.tiltedTrack.en)}</SelectItem>
                <SelectItem value="vertical">{text(playSettingsCopy.verticalTrack.zh, playSettingsCopy.verticalTrack.en)}</SelectItem>
              </SelectContent>
            </Select>
          </div>}
          {trackLayout === 'tilted' &&
            <PlaySettingSlider label={text('轨道倾斜度', 'Lane tilt')} description={text('只改变透视，不影响判定', 'Changes perspective without affecting judgment')}
              min={1} max={45} value={Math.max(1, preferences.laneTilt)} unit="°" onCommit={(laneTilt) => setPreferences((current) => ({ ...current, laneTilt }))} />}
          <div className="setting-row">
            <strong>{trackBackgroundDimmingLabel}</strong>
            <Switch aria-label={trackBackgroundDimmingLabel} checked={preferences.trackBackgroundBlur}
              onCheckedChange={(trackBackgroundBlur) => setPreferences((current) => ({ ...current, trackBackgroundBlur }))} />
          </div>
        </section>
        <section className="settings-pane play-settings-pane">
          <div className="settings-title"><span><Timer size={18} /></span><div><h3>{text('判定', 'Judgment')}</h3></div></div>
          <div className="config-block"><span>{text('判定宽松度', 'Timing window')}</span><div className="moon-segmented">{timingOptions.map(({ value, label }) => <button key={value} className={preferences.timingWindow === value ? 'active' : ''} aria-pressed={preferences.timingWindow === value} onClick={() => setPreferences((current) => ({ ...current, timingWindow: value }))}>{label}</button>)}</div></div>
          <div className="config-block">
            <span>{judgmentDisplayLabel}</span>
            <Select value={preferences.judgmentDisplay} onValueChange={(judgmentDisplay) => {
              if (judgmentDisplay === 'lane' || judgmentDisplay === 'center') {
                setPreferences((current) => ({ ...current, judgmentDisplay }))
              }
            }}>
              <SelectTrigger aria-label={judgmentDisplayLabel}><SelectValue /></SelectTrigger>
              <SelectContent position="popper" align="start">
                <SelectItem value="lane">{text(playSettingsCopy.judgmentLane.zh, playSettingsCopy.judgmentLane.en)}</SelectItem>
                <SelectItem value="center">{text(playSettingsCopy.judgmentCenter.zh, playSettingsCopy.judgmentCenter.en)}</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </section>
      </SettingsModule>
      <SettingsModule id="about">
        <section className="settings-pane about-grid"><div><span>{text('运行环境', 'Environment')}</span><strong>{window.sylunae ? text('Electron 桌面端', 'Electron desktop') : text('Web 浏览器', 'Web browser')}</strong></div><div><span>{text('应用版本', 'App version')}</span><strong>0.1.0</strong></div><div><span>{text('渲染引擎', 'Rendering engine')}</span><strong>{window.sylunae ? `Chromium ${window.sylunae.versions.chrome}` : text('当前浏览器', 'Current browser')}</strong></div><div><span>{text('设计系统', 'Design system')}</span><strong>shadcn/ui + Tailwind CSS</strong></div></section>
      </SettingsModule>
    </div>
  </AppScreen>
}
