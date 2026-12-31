import { expect, it } from 'vitest'
import { syncBackgroundVideoTime } from '@/features/playtest/backgroundVideo'

function videoAt(currentTime: number) {
  return { currentTime, duration: 120, readyState: 4, seeking: false, paused: false, playbackRate: 1 } as HTMLVideoElement
}

it('corrects phone video drift without seeking and restores the chart rate once aligned', () => {
  const video = videoAt(10)
  syncBackgroundVideoTime(video, 11200, 1000, 1, .15, true)
  expect(video.currentTime).toBe(10)
  expect(video.playbackRate).toBeCloseTo(1.05)
  syncBackgroundVideoTime(video, 11020, 1000, 1, .15, true)
  expect(video.playbackRate).toBe(1)
  syncBackgroundVideoTime(video, 10800, 1000, .75, .15, true)
  expect(video.currentTime).toBe(10)
  expect(video.playbackRate).toBeCloseTo(.75 * .95)
})

it('handles loop boundaries, seeks large offsets and preserves normal desktop synchronization', () => {
  const video = videoAt(119.96)
  syncBackgroundVideoTime(video, 120010, 0, 1, .15, true)
  expect(video.currentTime).toBe(119.96)
  syncBackgroundVideoTime(video, 122000, 0, 1, .15, true)
  expect(video.currentTime).toBe(2)
  syncBackgroundVideoTime(video, 2200, 0, 1)
  expect(video.currentTime).toBe(2.2)
})
