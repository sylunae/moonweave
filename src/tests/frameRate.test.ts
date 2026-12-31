import { describe, expect, it, vi } from 'vitest'
import { createFrameRateController } from '@/app/frameRate'

function createHost() {
  let nextHandle = 0
  const callbacks = new Map<number, FrameRequestCallback>()
  const host = {
    requestAnimationFrame: vi.fn((callback: FrameRequestCallback) => {
      const handle = ++nextHandle
      callbacks.set(handle, callback)
      return handle
    }),
    cancelAnimationFrame: vi.fn((handle: number) => { callbacks.delete(handle) }),
  }
  return {
    host,
    frame(timestamp: number) {
      const queued = [...callbacks.entries()]
      for (const [handle, callback] of queued) {
        if (callbacks.delete(handle)) callback(timestamp)
      }
    },
  }
}

describe('frame-rate controller', () => {
  it('limits callbacks to the selected rate and keeps them cancellable', () => {
    const { host, frame } = createHost()
    const setLimit = createFrameRateController(host)
    const callback = vi.fn((timestamp: number) => {
      if (timestamp < 17) host.requestAnimationFrame(callback)
    })

    setLimit(60)
    const handle = host.requestAnimationFrame(callback)
    host.cancelAnimationFrame(handle)
    host.requestAnimationFrame(callback)
    frame(0)
    frame(8)
    frame(16)
    frame(17)

    expect(callback).toHaveBeenCalledTimes(2)
    expect(callback).toHaveBeenNthCalledWith(1, 0)
    expect(callback).toHaveBeenNthCalledWith(2, 17)
  })

  it('supports a 120 FPS limit', () => {
    const { host, frame } = createHost()
    const setLimit = createFrameRateController(host)
    const callback = vi.fn((timestamp: number) => {
      if (timestamp < 9) host.requestAnimationFrame(callback)
    })

    setLimit(120)
    host.requestAnimationFrame(callback)
    frame(0)
    frame(8)
    frame(9)

    expect(callback).toHaveBeenCalledTimes(2)
    expect(callback).toHaveBeenNthCalledWith(2, 9)
  })

  it('passes requests through unchanged when unlimited', () => {
    const { host, frame } = createHost()
    const setLimit = createFrameRateController(host)
    const callback = vi.fn()

    setLimit('unlimited')
    const handle = host.requestAnimationFrame(callback)
    frame(5)

    expect(handle).toBe(1)
    expect(callback).toHaveBeenCalledWith(5)
    expect(host.requestAnimationFrame).toHaveBeenCalledTimes(1)
  })
})
