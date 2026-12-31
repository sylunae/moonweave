export type FrameRateLimit = 60 | 120 | 'unlimited'

type AnimationFrameHost = Pick<Window, 'requestAnimationFrame' | 'cancelAnimationFrame'>

export function createFrameRateController(host: AnimationFrameHost) {
  const nativeRequestAnimationFrame = host.requestAnimationFrame.bind(host)
  const nativeCancelAnimationFrame = host.cancelAnimationFrame.bind(host)
  const pending = new Map<number, FrameRequestCallback>()
  let limit: FrameRateLimit = 'unlimited'
  let nextHandle = -1
  let scheduledHandle: number | null = null
  let nextFrameTime: number | null = null
  let installed = false

  const schedule = () => {
    if (scheduledHandle === null && pending.size > 0) {
      scheduledHandle = nativeRequestAnimationFrame(runFrame)
    }
  }

  const runFrame: FrameRequestCallback = (timestamp) => {
    scheduledHandle = null
    const interval = limit === 'unlimited' ? 0 : 1000 / limit
    // Allow for browser timestamps rounded to tenths of a millisecond.
    if (nextFrameTime !== null && timestamp + 0.1 < nextFrameTime) {
      schedule()
      return
    }

    // Carry refresh delay forward, but discard missed frames after a stall.
    nextFrameTime = nextFrameTime === null || timestamp - nextFrameTime >= interval
      ? timestamp + interval
      : nextFrameTime + interval
    const callbacks = [...pending.entries()]
    try {
      for (const [handle, callback] of callbacks) {
        if (pending.delete(handle)) callback(timestamp)
      }
    } finally {
      schedule()
    }
  }

  const requestAnimationFrame: typeof host.requestAnimationFrame = (callback) => {
    if (limit === 'unlimited') return nativeRequestAnimationFrame(callback)
    const handle = nextHandle--
    pending.set(handle, callback)
    schedule()
    return handle
  }

  const cancelAnimationFrame: typeof host.cancelAnimationFrame = (handle) => {
    if (handle < 0) pending.delete(handle)
    else nativeCancelAnimationFrame(handle)
  }

  return (nextLimit: FrameRateLimit) => {
    limit = nextLimit
    nextFrameTime = null
    if (!installed && nextLimit !== 'unlimited') {
      host.requestAnimationFrame = requestAnimationFrame
      host.cancelAnimationFrame = cancelAnimationFrame
      installed = true
    }
  }
}

let applyFrameRateLimit: ((limit: FrameRateLimit) => void) | null = null

export function setFrameRateLimit(limit: FrameRateLimit) {
  if (typeof window === 'undefined') return
  applyFrameRateLimit ??= createFrameRateController(window)
  applyFrameRateLimit(limit)
}
