export const defaultHitVolume = 150
export const maxHitVolume = 300

export function normalizeHitVolume(value: unknown) {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(maxHitVolume, Math.max(0, Math.round(value)))
    : defaultHitVolume
}

// Reserve input range for overlapping hits. WaveShaper clamps its input to +/-1.
export const hitHeadroom = 4
export function hitPeakCurve() {
  return Float32Array.from({ length: 4097 }, (_, i) => {
    const x = (i / 2048 - 1) * hitHeadroom
    const excess = Math.abs(x) - .85
    return excess <= 0 ? x : Math.sign(x) * (.85 + .14 * Math.tanh(excess / .14))
  })
}
