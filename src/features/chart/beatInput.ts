// Keep short decimals. For recurring grid divisions, show a compact mixed fraction.
export function beatText(beat: number) {
  const decimal = String(Number(beat.toFixed(9)))
  if ((decimal.split('.')[1]?.length ?? 0) <= 6) return decimal
  const magnitude = Math.abs(beat)
  const whole = Math.floor(magnitude)
  const part = magnitude - whole
  for (let denominator = 3; denominator <= 64; denominator++) {
    const numerator = Math.round(part * denominator)
    if (numerator > 0 && numerator < denominator && Math.abs(part - numerator / denominator) < 5e-10) {
      return (beat < 0 ? '-' : '') + (whole ? whole + ' ' : '') + numerator + '/' + denominator
    }
  }
  return decimal
}

export function parseBeatInput(text: string) {
  const value = text.trim()
  if (!value) return NaN
  const fraction = /^([+-]?)(?:(\d+)\s+(?:\+\s*)?)?(\d+)\s*\/\s*(\d+)$/.exec(value)
  if (!fraction) return Number(value)
  const [, sign, whole, numerator, denominator] = fraction
  return (sign === '-' ? -1 : 1) * (Number(whole ?? 0) + Number(numerator) / Number(denominator))
}
