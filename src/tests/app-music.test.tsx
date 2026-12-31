// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { AppMusic, useMusicPreview } from '@/app/AppMusic'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function Library({ preview = false }) {
  useMusicPreview(preview)
  return null
}

it('keeps one player across menu routes and pauses it for previews and gameplay', () => {
  const context = { resume: vi.fn(), suspend: vi.fn(), close: vi.fn() }
  const request = { open: vi.fn(), send: vi.fn(), abort: vi.fn() }
  vi.stubGlobal('AudioContext', class { constructor() { return context } })
  vi.stubGlobal('XMLHttpRequest', class { constructor() { return request } })
  const app = render(<AppMusic active><Library /></AppMusic>)
  expect(context.resume).toHaveBeenCalledOnce()
  app.rerender(<AppMusic active><div>Community</div></AppMusic>)
  expect(context.suspend).not.toHaveBeenCalled()
  app.rerender(<AppMusic active><Library preview /></AppMusic>)
  expect(context.suspend).toHaveBeenCalledOnce()
  app.rerender(<AppMusic active><Library /></AppMusic>)
  expect(context.resume).toHaveBeenCalledTimes(2)
  app.rerender(<AppMusic active={false}><div>Play</div></AppMusic>)
  expect(context.suspend).toHaveBeenCalledTimes(2)
  app.rerender(<AppMusic active><div>Settings</div></AppMusic>)
  expect(context.resume).toHaveBeenCalledTimes(3)
  expect(request.send).toHaveBeenCalledOnce()
  expect(context.close).not.toHaveBeenCalled()
  app.unmount()
  expect(context.close).toHaveBeenCalledOnce()
})
