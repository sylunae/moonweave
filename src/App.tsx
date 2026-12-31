import { AppMusic } from '@/app/AppMusic'
import { lazy, Suspense, useEffect, useLayoutEffect, useState } from 'react'
import { NAVIGATE_EVENT, navigate } from '@/app/navigation'
import { appConfig, isRouteId, type RouteId } from '@/config/app'
import { AppNavigation } from '@/components/AppNavigation'
import { EarlyAccessDialog } from '@/components/EarlyAccessDialog'
import { PageLoader } from '@/components/PageLoader'
import { TooltipProvider } from '@/components/ui/tooltip'
import { ChartProvider } from '@/features/chart/ChartProvider'
import { PlatformProvider } from '@/features/platform/PlatformProvider'

const pages = {
  manage: lazy(() => import('@/pages/ChartManagementPage')),
  editor: lazy(() => import('@/pages/ChartEditorPage')),
  profile: lazy(() => import('@/pages/ProfilePage')),
  community: lazy(() => import('@/pages/CommunityPage')),
}
const PlaytestPage = lazy(() => import('@/pages/PlaytestPage'))
const SettingsPage = lazy(() => import('@/pages/SettingsPage'))

function initialRoute(): RouteId {
  const value = new URLSearchParams(window.location.search).get('page')
  return value && isRouteId(value) ? value : 'manage'
}

function DismissBootSplash() {
  useLayoutEffect(() => {
    const splash = document.getElementById('boot-splash')
    if (!splash || splash.hasAttribute('data-leaving')) return
    if (!splash.animate || document.documentElement.dataset.reduceMotion === 'true' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      splash.remove()
      return
    }

    splash.setAttribute('data-leaving', '')
    splash.setAttribute('aria-hidden', 'true')
    const sweep = Array.from(splash.querySelectorAll('.boot-wordmark-reveal, .boot-wordmark-fill'), (layer) => ({
      layer,
      transform: getComputedStyle(layer).transform,
    }))
    for (const { layer, transform } of sweep) {
      // Finish the sweep from its current position, including fast starts.
      for (const animation of layer.getAnimations()) animation.cancel()
      layer.animate([{ transform }, { transform: 'none' }], { duration: 100, easing: 'ease-out', fill: 'forwards' })
    }
    const fade = splash.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: 'ease-out', fill: 'forwards' })
    void fade.finished.then(() => splash.remove(), () => splash.remove())
  }, [])
  return null
}

export default function App({ showEarlyAccessNotice }: { showEarlyAccessNotice: boolean }) {
  const [earlyAccessOpen, setEarlyAccessOpen] = useState(showEarlyAccessNotice)
  const [{ route, settingsFromPlay, playFromEditor }, setLocation] = useState(() => ({
    route: initialRoute(), settingsFromPlay: false, playFromEditor: false,
  }))
  const Page = route === 'playtest' || route === 'settings' ? null : pages[route]
  const hasAppTitlebar = Boolean(window.sylunae)

  useEffect(() => {
    const syncRouteUrl = () => {
      const url = new URL(window.location.href)
      if (route === 'manage') url.searchParams.delete('page')
      else url.searchParams.set('page', route)
      if (url.href !== window.location.href) window.history.replaceState(window.history.state, '', url)
    }
    syncRouteUrl()
    window.addEventListener('popstate', syncRouteUrl)
    return () => window.removeEventListener('popstate', syncRouteUrl)
  }, [route])

  useEffect(() => {
    const onNavigate = (event: Event) => {
      const next = (event as CustomEvent<RouteId>).detail
      setLocation((current) => current.route === next ? current : {
        route: next,
        settingsFromPlay: next === 'settings' && current.route === 'playtest',
        playFromEditor: next === 'playtest' && !current.settingsFromPlay
          ? current.route === 'editor'
          : current.playFromEditor,
      })
    }
    window.addEventListener(NAVIGATE_EVENT, onNavigate)
    return () => window.removeEventListener(NAVIGATE_EVENT, onNavigate)
  }, [])

  const showNavigation = !settingsFromPlay && route !== 'editor' && route !== 'playtest'

  return <TooltipProvider><AppMusic active={showNavigation}><ChartProvider><PlatformProvider>
    <div className={`app-shell${hasAppTitlebar ? ' has-app-titlebar' : ''}`}>
      {hasAppTitlebar && route !== 'playtest' && route !== 'editor' && <header className="app-titlebar"><div className="app-titlebar-drag" /><span>{appConfig.titlebar}</span></header>}
      {showNavigation && <AppNavigation route={route} />}
      {(route === 'playtest' || settingsFromPlay) && <main className="content-shell route-playtest" hidden={settingsFromPlay}>
        <Suspense fallback={<PageLoader />}>
          <PlaytestPage fromEditor={playFromEditor} onSettings={() => navigate('settings')} settingsOpen={settingsFromPlay} />
          <DismissBootSplash />
        </Suspense>
      </main>}
      {route !== 'playtest' && <main className={`content-shell route-${route}`} key={route}>
        <Suspense fallback={<PageLoader />}>
          {Page ? <Page allowCommunityNotice={!earlyAccessOpen} /> : <SettingsPage onBackToPlay={settingsFromPlay ? () => navigate('playtest') : undefined} />}
          <DismissBootSplash />
        </Suspense>
      </main>}
      {showEarlyAccessNotice && <EarlyAccessDialog onDismiss={() => setEarlyAccessOpen(false)} />}
    </div>
  </PlatformProvider></ChartProvider></AppMusic></TooltipProvider>
}
