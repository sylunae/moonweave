import { expect, it } from 'vitest'
import { copyChartSelection, mapChartSelection } from '@/features/chart/chartClipboard'
import { normalizeChart } from '@/features/chart/types'

const chart = normalizeChart({ bpm: 120, duration: 5000, notes: [
  { id: 'a', lane: 0, kind: 'note', time: 500 },
  { id: 'b', lane: 1, kind: 'hold', time: 1000, endTime: 1500 },
] })

it('preserves the empty first beat of a region pasted into the same chart', () => {
  const selection = copyChartSelection('chart', chart, chart.notes, [], 0, 4)
  expect(mapChartSelection(selection, 'chart', chart, 2000, 4)?.notes).toMatchObject([
    { time: 2500 }, { time: 3000, endTime: 3500 },
  ])
  expect(mapChartSelection(selection, 'chart', chart, 4000, 4)).toBeNull()
})

it('aligns the earliest note to the paste point for a direct selection', () => {
  const selection = copyChartSelection('chart', chart, chart.notes, [], undefined, 4)
  expect(mapChartSelection(selection, 'chart', chart, 2000, 4)?.notes).toMatchObject([
    { time: 2000 }, { time: 2500, endTime: 3000 },
  ])
})
