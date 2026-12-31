export function syncBackgroundVideoTime(
  video: HTMLVideoElement,
  chartTime: number,
  startTime: number,
  playbackRate: number,
  tolerance = 0.15,
  smoothDrift = false,
) {
  if (video.readyState === 0) return
  const requestedTime = Math.max(0, chartTime - startTime) / 1000
  const targetTime = Number.isFinite(video.duration) && video.duration > 0 ? requestedTime % video.duration : requestedTime
  let drift = targetTime - video.currentTime
  const continuous = smoothDrift && !video.paused && !video.seeking
  if (continuous && Number.isFinite(video.duration) && Math.abs(drift) > video.duration / 2) {
    drift -= Math.sign(drift) * video.duration
  }
  // A seek flushes decoded frames. Correct small offsets on the muted video
  // gradually, keeping the audio and judgment clocks untouched.
  let rate = playbackRate
  if (continuous && Math.abs(drift) <= 0.6) {
    if (Math.abs(drift) > 0.06) rate *= drift > 0 ? 1.05 : 0.95
  } else if (!video.seeking && Math.abs(drift) > tolerance) {
    video.currentTime = targetTime
  }
  if (Math.abs(video.playbackRate - rate) > 0.0001) video.playbackRate = rate
}

export function canPlayBackgroundVideo(audio: Pick<HTMLMediaElement, 'paused' | 'ended' | 'seeking' | 'readyState'>, chartTime: number, startTime: number) {
  return !audio.paused && !audio.ended && !audio.seeking
    && audio.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA && chartTime >= startTime && !document.hidden
}
