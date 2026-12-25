// @vitest-environment jsdom
import { act, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { fireEvent, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { TooltipProvider } from '@/components/ui/tooltip'
import { ChartEditor } from '@/features/chart/ChartEditor'
import { scrollPositionAtTime } from '@/features/chart/tempoMap'
import { normalizeChart, type Chart } from '@/features/chart/types'
import ChartEditorPage from '@/pages/ChartEditorPage'

vi.mock('@/app/preferences', async (importOriginal) => {
  const preferences = await importOriginal<typeof import('@/app/preferences')>()
  return { ...preferences, usePreferences: () => ({ preferences: preferences.defaultPreferences }) }
})
vi.mock('@/app/i18n', () => ({ useI18n: () => ({ text: (_zh: string, en: string) => en }) }))
let useEditorChart: () => { chart: Chart; currentTime: number; activeChartId: string; commitEdit: (edit: (chart: Chart) => Chart) => void }
vi.mock('@/features/chart/ChartProvider', () => ({ useChart: () => useEditorChart() }))

const notes = [
  { id: 'a', lane: 0, time: 1000, kind: 'note' as const },
  { id: 'b', lane: 2, time: 1500, endTime: 2000, kind: 'hold' as const },
  { id: 'c', lane: 3, time: 3000, kind: 'note' as const },
]
let element: HTMLDivElement
let root: ReturnType<typeof createRoot>
const onRegionLine = vi.fn()
const onRegionMove = vi.fn()
const onNotesChange = vi.fn()
const onSelectionChange = vi.fn()

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  element = document.createElement('div')
  document.body.appendChild(element)
  root = createRoot(element)
  vi.clearAllMocks()
})
afterEach(async () => {
  await act(async () => root.unmount())
  element.remove()
  vi.unstubAllGlobals()
})
async function render(region: { start: number; end: number | null } | null = { start: 500, end: 2000 }) {
  await act(async () => root.render(<ChartEditor chart={normalizeChart({ bpm: 120, notes })} currentTime={1000} subdivision={4} tool="region"
    holdStart={null} selectedIds={new Set(region?.end != null ? ['a', 'b'] : [])} region={region} isPlaying={false}
    onSeek={vi.fn()} onNotesChange={onNotesChange} onHoldStart={vi.fn()} onSelectionChange={onSelectionChange}
    onRegionLine={onRegionLine} onRegionMove={onRegionMove} onTempoLine={vi.fn()} onEffectLine={vi.fn()} onEffectEdit={vi.fn()}
    onZoomChange={vi.fn()} onSubdivisionChange={vi.fn()} />))
  vi.spyOn(element.querySelector('.lanes')!, 'getBoundingClientRect').mockReturnValue({ width: 400 } as DOMRect)
}
async function pointer(target: EventTarget, type: string, x = 50, y = 500) {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: x, clientY: y })
  Object.assign(event, { pointerId: 1, pointerType: 'mouse' })
  await act(async () => { target.dispatchEvent(event) })
}

it.each([true, false])('pastes region speed effects with notes present: %s', async (withNotes) => {
  const original = normalizeChart({ bpm: 120, duration: 4000, notes: withNotes ? [{ ...notes[0], time: 625 }] : [], effects: [
    { id: 'instant', type: 'scrollSpeed', time: 500, multiplier: 2, transition: 'instant' },
    { id: 'ramp', type: 'scrollSpeed', time: 750, endTime: 1000, multiplier: 1, transition: 'linear', curve: 'custom', bezier: [0.2, 0.3, 0.8, 0.9] },
    { id: 'partial', type: 'scrollSpeed', time: 1125, endTime: 1500, multiplier: 2, transition: 'linear' },
  ] })
  let chart = original
  let setTime!: (time: number) => void
  function Editor() {
    const [current, setCurrent] = useState(original)
    const [currentTime, setCurrentTime] = useState(1000)
    chart = current
    setTime = setCurrentTime
    useEditorChart = () => ({ chart: current, currentTime, activeChartId: 'chart', commitEdit: setCurrent })
    return <TooltipProvider><ChartEditorPage /></TooltipProvider>
  }
  await act(async () => root.render(<Editor />))
  const page = within(element)
  fireEvent.click(page.getByRole('button', { name: 'Region' }))
  const lane = element.querySelector('.edit-lane')!
  for (const time of [500, 1125]) {
    const y = 500 - (scrollPositionAtTime(original, time) - scrollPositionAtTime(original, 1000)) / 1000 * original.settings.editorZoom
    fireEvent.click(lane, { clientY: y })
  }

  const copy = page.getByRole<HTMLButtonElement>('button', { name: 'Copy selection' })
  expect(copy.disabled).toBe(false)
  if (withNotes) fireEvent.keyDown(document.body, { key: 'c', ctrlKey: true })
  else fireEvent.click(copy)
  await act(async () => setTime(3750))
  const paste = page.getByRole<HTMLButtonElement>('button', { name: 'Paste at the current judgment line' })
  expect(paste.disabled).toBe(false)
  fireEvent.click(paste)
  expect(chart).toBe(original)
  expect(page.getByRole('status').textContent).toContain('outside the chart duration')

  await act(async () => setTime(3000))
  await act(async () => { fireEvent.keyDown(document.body, { key: 'v', ctrlKey: true }) })
  expect(page.getByRole('status').textContent).toContain('Region contents pasted')
  expect(chart.effects).toEqual([...original.effects,
    { ...original.effects[0], id: expect.any(String), time: 3000 },
    { ...original.effects[1], id: expect.any(String), time: 3250, endTime: 3500 },
  ])
  expect(new Set(chart.effects.map(effect => effect.id)).size).toBe(5)
  expect(chart.notes.map(note => note.time)).toEqual(withNotes ? [625, 3125] : [])

  const pasted = chart
  fireEvent.click(paste)
  expect(chart).toBe(pasted)
})

it('keeps a copied region through editor remounts and fits it to another song’s beat grid', async () => {
  const source = normalizeChart({ bpm: 120, offset: 250, duration: 4000, bpmChanges: [{ time: 1250, bpm: 240 }],
    notes: [{ ...notes[1], time: 1250, endTime: 1750, animation: { speed: 1, keys: {
      opacity: [{ at: 1, value: 0.5, curve: 'step' }], hitOpacity: [{ at: 100, value: 0.5, curve: 'step' }],
    } } }],
    effects: [{ id: 'speed', type: 'scrollSpeed', time: 1000, multiplier: 2, transition: 'instant' }],
  })
  const target = normalizeChart({ bpm: 60, offset: 100, duration: 4000, bpmChanges: [{ time: 1600, bpm: 120 }],
    notes: [{ ...notes[0], time: 100 }],
  })
  let chart = source
  function Editor({ initial, id, time }: { initial: Chart; id: string; time: number }) {
    const [current, setCurrent] = useState(initial)
    chart = current
    useEditorChart = () => ({ chart: current, currentTime: time, activeChartId: id, commitEdit: setCurrent })
    return <TooltipProvider><ChartEditorPage /></TooltipProvider>
  }
  await act(async () => root.render(<Editor key="source" id="source" initial={source} time={1000} />))
  const page = within(element)
  fireEvent.click(page.getByRole('button', { name: 'Region' }))
  const lane = element.querySelector('.edit-lane')!
  for (const time of [750, 1750]) {
    const y = 500 - (scrollPositionAtTime(source, time) - scrollPositionAtTime(source, 1000)) / 1000 * source.settings.editorZoom
    fireEvent.click(lane, { clientY: y })
  }
  fireEvent.click(page.getByRole('button', { name: 'Copy selection' }))

  await act(async () => root.render(<Editor key="target" id="target" initial={target} time={850} />))
  fireEvent.click(page.getByRole('button', { name: 'Paste at the current judgment line' }))
  expect(chart.notes).toEqual([target.notes[0], {
    ...source.notes[0], id: expect.any(String), time: 1725, endTime: 2725,
    animation: { speed: 1, keys: {
      opacity: [{ at: 0.75, value: 0.5, curve: 'step' }], hitOpacity: [{ at: 100, value: 0.5, curve: 'step' }],
    } },
  }])
  expect(chart.notes[1].id).not.toBe(source.notes[0].id)
  expect(chart.effects).toEqual([{ ...source.effects[0], id: expect.any(String), time: 1350 }])
  expect(chart.bpmChanges).toEqual(target.bpmChanges)
  expect(chart.offset).toBe(target.offset)
})

it.each(['.edit-lane', '.editor-note'])('selects a region on click, never on pointerdown (%s)', async (selector) => {
  await render(null)
  const target = element.querySelector(selector)!
  await pointer(target, 'pointerdown')
  expect(onRegionLine).not.toHaveBeenCalled()
  await pointer(window, 'pointerup')
  await pointer(target, 'click')
  expect(onRegionLine).toHaveBeenCalledTimes(1)
  expect(onNotesChange).not.toHaveBeenCalled()
})

it.each(['.edit-lane', '.editor-note'])('moves the entire selection and suppresses the click after dragging (%s)', async (selector) => {
  await render()
  const target = element.querySelector(selector)!
  await pointer(target, 'pointerdown')
  await pointer(window, 'pointermove', 150, 385)
  expect(onNotesChange).not.toHaveBeenCalled()
  await pointer(window, 'pointerup', 150, 385)
  await pointer(target, 'click', 150, 385)
  expect(onNotesChange).toHaveBeenCalledExactlyOnceWith([
    { ...notes[0], lane: 1, time: 1500 },
    { ...notes[1], lane: 3, time: 2000, endTime: 2500 },
    notes[2],
  ])
  expect(onRegionMove).toHaveBeenCalledExactlyOnceWith(500)
  expect(onRegionLine).not.toHaveBeenCalled()
  expect(onSelectionChange).not.toHaveBeenCalled()
  await pointer(target, 'pointerdown')
  await pointer(window, 'pointerup')
  await pointer(target, 'click')
  expect(onRegionLine).toHaveBeenCalledTimes(1)
})

it('cancels dragging without changing notes or selection', async () => {
  await render()
  const target = element.querySelector('.editor-note')!
  await pointer(target, 'pointerdown')
  await pointer(window, 'pointermove', 150, 385)
  await pointer(window, 'pointercancel')
  expect(onNotesChange).not.toHaveBeenCalled()
  expect(onRegionMove).not.toHaveBeenCalled()
  expect(onRegionLine).not.toHaveBeenCalled()
  expect(onSelectionChange).not.toHaveBeenCalled()
  expect(element.querySelectorAll('.editor-note.selected')).toHaveLength(2)
})

it('keeps HOLD after keyboard deletion, region deletion and exiting the delete tool', async () => {
  const commitNotes = vi.fn()
  useEditorChart = () => ({ chart: normalizeChart({ notes }), currentTime: 1000, activeChartId: 'chart', commitEdit: vi.fn(), commitNotes })
  await act(async () => root.render(<TooltipProvider><ChartEditorPage /></TooltipProvider>))
  const button = (name: string) => within(element).getByRole('button', { name })
  const hold = button('HOLD')
  const key = (code: string) => fireEvent.keyDown(document.body, { code })
  key('Digit2')
  expect(hold.getAttribute('aria-pressed')).toBe('true')
  fireEvent.keyDown(document.body, { code: 'Digit1', ctrlKey: true })
  const input = element.appendChild(document.createElement('input'))
  fireEvent.keyDown(input, { code: 'Digit1' })
  input.remove()
  expect(hold.getAttribute('aria-pressed')).toBe('true')
  for (const mode of ['HOLD', 'Region']) {
    fireEvent.click(button(mode))
    fireEvent.keyDown(document.body, { key: 'a', ctrlKey: true })
    key('Delete')
    expect(commitNotes).toHaveBeenLastCalledWith([])
    expect(hold.getAttribute('aria-pressed')).toBe('true')
  }
  expect(commitNotes).toHaveBeenCalledTimes(2)
  fireEvent.click(button('Delete'))
  fireEvent.click(button('Delete'))
  expect(hold.getAttribute('aria-pressed')).toBe('true')
  key('KeyR')
  expect(button('Red zones').getAttribute('aria-pressed')).toBe('true')
  key('Numpad1')
  expect(button('NOTE').getAttribute('aria-pressed')).toBe('true')
})
