// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { LibraryPreview } from '@/features/chart/LibraryPreview'
import { DEFAULT_CHART, type Chart, type ChartNote } from '@/features/chart/types'

vi.mock('@/app/i18n', () => ({ useI18n: () => ({ text: (_zh: string, en: string) => en }) }))
vi.mock('@/features/chart/ChartProvider', () => ({
  useChart: () => ({ inspectAudio: async () => 'blob:audio', showToast: vi.fn() }),
}))

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

async function startPreview(chart: Chart, fraction = 0) {
  const draws: { y: number; alpha: number }[] = []
  const beatLines: number[] = []
  const context = {
    globalAlpha: 1,
    clearRect() {}, scale() {}, setTransform() {}, translate() {}, rotate() {}, strokeRect() {},
    fillRect(_x: number, y: number, width: number, height: number) {
      if (width === 200 && height === 1) beatLines.push(y)
    },
    drawImage(_sprite: HTMLCanvasElement, _x: number, y: number) {
      draws.push({ y, alpha: this.globalAlpha })
    },
  }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D)
  vi.spyOn(HTMLCanvasElement.prototype, 'clientWidth', 'get').mockReturnValue(200)
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {})
  let frame: FrameRequestCallback | undefined
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { frame = callback; return 1 })
  vi.stubGlobal('cancelAnimationFrame', vi.fn())
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  const { container } = render(<LibraryPreview id="chart" chart={chart} fraction={fraction}
    elapsed={{ current: null }} playhead={{ current: null }} onClose={vi.fn()} muted />)
  await act(async () => {})
  const audio = container.querySelector('audio')!
  return { audio, draws, beatLines, drawAt(seconds: number) {
    draws.length = 0
    beatLines.length = 0
    audio.currentTime = seconds
    frame?.(0)
  } }
}

it('draws visual-only notes at their animated positions after seeking and skips simulated hits', async () => {
  const visual: ChartNote = {
    id: 'visual', kind: 'note', lane: 0, time: 500, visualOnly: true,
    animation: { speed: 0, keys: {
      offset: [{ at: 4, value: 50, curve: 'step' }],
      opacity: [{ at: 4, value: 40, curve: 'step' }, { at: 5, value: 0, curve: 'step' }],
    } },
  }
  const chart = { ...DEFAULT_CHART, duration: 10_000, notes: [
    visual, { ...visual, id: 'at-start', time: 2000 }, { ...visual, id: 'disabled', disabled: true },
    { id: 'playable', kind: 'note', lane: 1, time: 2000 } as const,
  ] }
  const { audio, draws, drawAt } = await startPreview(chart, .2)
  expect(audio.currentTime).toBe(2)
  expect(draws).toEqual([
    { y: 140, alpha: 1 }, // Judgment line.
    { y: 52, alpha: .4 }, { y: 52, alpha: .4 }, // Both visual notes share the same animated position.
    { y: 113, alpha: 1 }, // Only the gameplay note triggers a hit ring.
  ])

  drawAt(2.5)
  expect(draws).toEqual([{ y: 140, alpha: 1 }])
})

it('stops ordinary notes and the beat grid, then moves both at the global speed', async () => {
  const { draws, beatLines, drawAt } = await startPreview({
    ...DEFAULT_CHART, duration: 5000,
    effects: [
      { id: 'stop', type: 'scrollSpeed', transition: 'instant', time: 1000, multiplier: 0 },
      { id: 'resume', type: 'scrollSpeed', transition: 'instant', time: 1500, multiplier: 2 },
    ],
    notes: [{ id: 'note', kind: 'note', lane: 0, time: 2000 }],
  })
  drawAt(1)
  expect(draws[1]?.y).toBe(24)
  expect(beatLines).toEqual([56])
  drawAt(1.25)
  expect(draws[1]?.y).toBe(24)
  expect(beatLines).toEqual([56])
  drawAt(1.75)
  expect(draws[1]?.y).toBe(80)
  expect(beatLines).toEqual([112, 0])
  drawAt(2)
  expect(draws).toEqual([{ y: 140, alpha: 1 }, { y: 113, alpha: 1 }])
})

it('shows BPM changes through the spacing of the beat grid', async () => {
  const { beatLines } = await startPreview({
    ...DEFAULT_CHART, duration: 5000, bpmChanges: [{ time: 500, bpm: 240 }],
  })
  expect(beatLines).toEqual([112, 84, 56, 28, 0])
})
