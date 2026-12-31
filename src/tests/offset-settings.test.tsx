// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { PreferencesProvider } from '@/app/preferences'
import { OffsetSettings } from '@/features/playtest/OffsetSettings'
import { END_MS, FIRST_MS, PULSE_MS, TOTAL } from '@/features/playtest/calibration'

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

it('uses the saved guide, shows each residual, auto-saves stable results and keeps them on retest', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.stubGlobal('localStorage', { getItem: () => JSON.stringify({ language: 'zh', playOffsetMs: 75 }), setItem: vi.fn() })
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  const frames = new Map<number, FrameRequestCallback>()
  let id = 0
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => { frames.set(++id, cb); return id })
  vi.stubGlobal('cancelAnimationFrame', (n: number) => frames.delete(n))
  const advance = () => act(() => {
    const pending = [...frames.values()]
    frames.clear()
    pending.forEach(cb => cb(0))
  })
  render(<PreferencesProvider><OffsetSettings /></PreferencesProvider>)
  const input = screen.getByRole('spinbutton') as HTMLInputElement
  expect(input.value).toBe('75')
  fireEvent.click(screen.getByText('节奏校准'))
  await act(async () => fireEvent.click(screen.getByText('开始检测')))
  const player = document.querySelector('audio')!
  expect(player.play).toHaveBeenCalledOnce()
  expect(screen.getByText('当前偏移 +75 ms')).toBeTruthy()
  expect(END_MS).toBeLessThan(9000)
  player.currentTime = (FIRST_MS + 75) / 1000
  advance()
  expect(screen.getByRole('button', { name: '击打重拍' }).style.getPropertyValue('--note-y')).toBe('75%')
  for (let i = 0; i < TOTAL; i++) {
    player.currentTime = (FIRST_MS + i * PULSE_MS + 200) / 1000
    advance()
    fireEvent.keyDown(window, { key: i % 2 ? ' ' : 'd', code: i % 2 ? 'Space' : 'KeyD' })
  }
  player.currentTime = 24.5
  advance()
  expect(screen.getByText('已自动设置 +200 ms')).toBeTruthy()
  expect(input.value).toBe('200')
  expect(screen.getAllByText('+125 ms')).toHaveLength(TOTAL)
  await act(async () => fireEvent.click(screen.getByText('重新检测')))
  expect(screen.getByText('当前偏移 +200 ms')).toBeTruthy()
  player.currentTime = (FIRST_MS + 200) / 1000
  advance()
  expect(screen.getByRole('button', { name: '击打重拍' }).style.getPropertyValue('--note-y')).toBe('75%')
  fireEvent.keyDown(window, { code: 'Space', key: ' ' })
  expect(screen.getByText('正好 0 ms')).toBeTruthy()
  player.currentTime += .04
  fireEvent.keyDown(window, { code: 'Space', key: ' ' })
  expect(screen.getByText('重复 · 偏晚 +40 ms')).toBeTruthy()
  player.currentTime = END_MS / 1000
  advance()
  expect(screen.getByRole('alert').textContent).toContain('保留原偏移')
  expect(input.value).toBe('200')
  fireEvent.click(screen.getByText('完成'))
  expect(screen.queryByRole('dialog')).toBeNull()
  fireEvent.change(input, { target: { value: '-35' } })
  fireEvent.blur(input)
  fireEvent.click(screen.getByRole('button', { name: '+1 ms' }))
  expect(input.value).toBe('-34')
  fireEvent.click(screen.getByText('归零'))
  expect(input.value).toBe('0')
})
