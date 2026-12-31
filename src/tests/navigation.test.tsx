// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { useState, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '@/App'
import { PreferencesProvider } from '@/app/preferences'
import { appConfig, isRouteId } from '@/config/app'

vi.mock('@/features/chart/ChartProvider', () => ({ useChart: () => ({ charts: [], libraryReady: true }), ChartProvider: ({ children }: { children: ReactNode }) => children }))
vi.mock('@/pages/ChartManagementPage', () => ({ default: () => <h1>Chart library</h1> }))
vi.mock('@/pages/PlaytestPage', () => ({
  default: function Playtest({ onSettings }: { onSettings: () => void }) {
    const [paused, setPaused] = useState(false)
    return paused ? <button onClick={onSettings}>Play options</button> : <button onClick={() => setPaused(true)}>Pause play</button>
  },
}))

beforeEach(() => {
  window.history.replaceState(null, '', '/')
  vi.stubGlobal('Audio', class { play = async () => {} })
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.stubGlobal('localStorage', { getItem: (key: string) => key === 'moonweave.community-upload-notice' ? '1' : JSON.stringify({ language: 'zh' }), setItem: vi.fn() })
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function renderApp() {
  return render(<PreferencesProvider><App showEarlyAccessNotice={false} /></PreferencesProvider>)
}

describe('application navigation', () => {
  it('recognizes public and hidden application routes', () => {
    expect(['profile', 'manage', 'community', 'settings', 'editor', 'playtest'].every(isRouteId)).toBe(true)
    expect(isRouteId('unknown')).toBe(false)
    expect(['home', 'uploads', 'constructor'].some(isRouteId)).toBe(false)
  })

  it('orders the four primary destinations the same way on desktop and mobile', () => {
    expect(Object.keys(appConfig.navigation)).toEqual(['profile', 'manage', 'community', 'settings'])
    expect(Object.values(appConfig.navigation).map((item) => item.label.zh)).toEqual(['头像', '谱面', '社区', '设置'])
  })

  it('opens the profile, community catalog and settings as pages', async () => {
    renderApp()
    const nav = screen.getByRole('navigation', { name: '主导航' })

    fireEvent.click(within(nav).getByRole('button', { name: '头像' }))
    expect((await screen.findByRole('region', { name: '头像' })).childElementCount).toBe(0)
    expect(within(nav).getByRole('button', { name: '头像', current: 'page' })).toBeTruthy()

    fireEvent.click(within(nav).getByRole('button', { name: '社区' }))
    const community = within(await screen.findByRole('region', { name: '社区' }))
    expect(community.getByRole('searchbox')).toBeTruthy()

    fireEvent.click(within(nav).getByRole('button', { name: '设置' }))
    expect(await screen.findByRole('heading', { name: '设置' })).toBeTruthy()
    const modules = within(screen.getByRole('navigation', { name: '设置模块' }))
    const appearance = screen.getByRole('region', { name: '外观' })
    const play = screen.getByRole('region', { name: '游玩' })
    const scroll = appearance.parentElement!
    expect(modules.getByRole('button', { name: '常规', current: 'location' })).toBeTruthy()
    expect(play.parentElement).toBe(scroll)
    expect(screen.queryByRole('dialog')).toBeNull()

    Object.defineProperties(scroll, { clientHeight: { value: 300 }, scrollHeight: { value: 1800 } })
    Object.defineProperty(appearance, 'offsetTop', { value: 200 })
    Object.defineProperty(play, 'offsetTop', { value: 1100 })
    Object.defineProperty(screen.getByRole('region', { name: '关于' }), 'offsetTop', { value: 1650 })

    fireEvent.click(modules.getByRole('button', { name: '游玩' }))
    expect(scroll.scrollTop).toBe(1100)
    expect(modules.getByRole('button', { name: '游玩', current: 'location' })).toBeTruthy()
    expect(screen.getByRole('region', { name: '外观' })).toBe(appearance)

    fireEvent.scroll(scroll, { target: { scrollTop: 350 } })
    expect(modules.getByRole('button', { name: '外观', current: 'location' })).toBeTruthy()
    fireEvent.scroll(scroll, { target: { scrollTop: 1500 } })
    expect(modules.getByRole('button', { name: '关于', current: 'location' })).toBeTruthy()
  })

  it('shows the upload notice once after early access on a direct community visit', async () => {
    const values = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => key === 'moonweave.community-upload-notice' ? values.get(key) ?? null : JSON.stringify({ language: 'zh' }),
      setItem: (key: string, value: string) => values.set(key, value),
    })
    window.history.replaceState(null, '', '/?page=community')
    const app = render(<PreferencesProvider><App showEarlyAccessNotice /></PreferencesProvider>)
    expect(screen.queryByText('社区谱面上传')).toBeNull()
    fireEvent.click(await screen.findByRole('button', { name: '开始使用' }))
    const notice = await screen.findByRole('dialog', { name: '社区谱面上传' })
    expect(notice.textContent).toContain('暂不支持用户上传自定义谱面')
    fireEvent.click(within(notice).getByRole('button', { name: '知道了' }))
    app.unmount()
    renderApp()
    expect(await screen.findByRole('region', { name: '社区' })).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it.each([true, false])('explains video stutter only for a selected phone download (phone=%s)', async phone => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: phone && query.includes('pointer: coarse'), addEventListener: vi.fn(), removeEventListener: vi.fn(),
    }))
    window.history.replaceState(null, '', '/?page=community')
    renderApp()
    const community = within(await screen.findByRole('region', { name: '社区' }))
    fireEvent.click(community.getByText('Cybernetic Vampire'))
    const toggle = community.getByRole('button', { name: /背景视频/ })
    const hint = () => community.queryByText(/手机游玩卡顿/)
    expect(hint()).toBeNull()
    fireEvent.click(toggle)
    expect(Boolean(hint())).toBe(phone)
    const download = community.getByRole('button', { name: /下载 ·/ })
    expect(download.getAttribute('aria-describedby')).toBe(hint()?.id ?? null)
    expect(download.hasAttribute('disabled')).toBe(false)
    fireEvent.click(toggle)
    expect(hint()).toBeNull()
  })

  it('navigates, searches and switches expanded community covers', async () => {
    window.history.replaceState(null, '', '/?page=community')
    renderApp()
    const community = within(await screen.findByRole('region', { name: '社区' }))
    expect(community.getByText('上传谱面').closest('button')!.hasAttribute('disabled')).toBe(true)
    fireEvent.click(community.getByText('414 PER SPEED'))
    expect(community.getByText('游玩')).toBeTruthy()
    expect(community.getByText(/下载 · 4.7 MB/)).toBeTruthy()
    fireEvent.click(community.getByText('示例数据'))
    const cover = community.getByText('12 版').closest('button')!
    expect(cover.getAttribute('aria-expanded')).toBe('false')
    fireEvent.keyDown(window, { key: '/' })
    expect(document.activeElement).toBe(community.getByRole('searchbox'))
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    cover.focus()
    fireEvent.keyDown(cover, { key: 'ArrowRight' })
    expect(document.activeElement).toBe(community.getByText('Cybernetic Vampire').closest('button'))
    fireEvent.click(cover)
    expect(community.getByText('Moonfall')).toBeTruthy()
    expect(community.getByText('Short Edit')).toBeTruthy()
    const search = community.getByRole('searchbox')
    fireEvent.change(search, { target: { value: '414 short kite' } })
    expect(community.getByText('Burst')).toBeTruthy()
    expect(community.queryByText('Moonfall')).toBeNull()
    expect(community.queryByText('Marathon')).toBeNull()
    fireEvent.change(search, { target: { value: '' } })
    fireEvent.click(community.getByRole('radio', { name: /已下载/ }))
    expect(community.queryByText('Moonfall')).toBeNull()
    expect(community.getByText('High Tide')).toBeTruthy()
    fireEvent.click(community.getAllByText('Field of hopes and dreams')[0].closest('button')!)
    expect(community.queryByText('High Tide')).toBeNull()
    expect(community.getByText('Encore')).toBeTruthy()
    fireEvent.click(community.getAllByText('Field of hopes and dreams')[0].closest('button')!)
    expect(community.queryByText('Encore')).toBeNull()
  })

  it('returns from play settings to the same paused session', async () => {
    window.history.replaceState(null, '', '/?page=playtest')
    renderApp()
    fireEvent.click(await screen.findByRole('button', { name: 'Pause play' }))
    fireEvent.click(screen.getByRole('button', { name: 'Play options' }))

    expect(await screen.findByRole('button', { name: '游玩', current: 'location' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Play options' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '返回试玩' }))
    expect(screen.getByRole('button', { name: 'Play options' })).toBeTruthy()
  })
})
