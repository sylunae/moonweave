import { scrollSpeedMap, type ChartEffect, type ScrollSpeedEffect } from './scrollSpeed'

export function effectLabel(event: ScrollSpeedEffect, effects: ChartEffect[]) {
  const from = event.startMultiplier ?? scrollSpeedMap(effects).speedBefore(event.time)
  const number = (value: number) => Number(value.toFixed(3))
  return event.transition === 'linear' ? `×${number(from)} → ×${event.multiplier}` : `×${event.multiplier}`
}
