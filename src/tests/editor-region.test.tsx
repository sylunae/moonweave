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

const setPreferences = vi.hoisted(() => vi.fn())
vi.mock('@/app/preferences', async (importOriginal) => {
  const preferences = await importOriginal<typeof import('@/app/preferences')>()
  return { ...preferences, usePreferences: () => ({ preferences: preferences.defaultPreferences, setPreferences }) }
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
const onSeek = vi.fn()
const onNotesChange = vi.fn()
const onSelectionChange = vi.fn()

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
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
    onSeek={onSeek} onNotesChange={onNotesChange} onHoldStart={vi.fn()} onSelectionChange={onSelectionChange}
    onRegionLine={onRegionLine} onRegionMove={onRegionMove} onTempoLine={vi.fn()} onEffectLine={vi.fn()} onEffectEdit={vi.fn()}
    onZoomChange={vi.fn()} />))
  vi.spyOn(element.querySelector('.lanes')!, 'getBoundingClientRect').mockReturnValue({ width: 400 } as DOMRect)
}
async function pointer(target: EventTarget, type: string, x = 50, y = 500) {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: x, clientY: y })
  Object.assign(event, { pointerId: 1, pointerType: 'mouse' })
  await act(async () => { target.dispatchEvent(event) })
}

it('keeps density open across drags and taps until explicitly toggled off', async () => {
  await render()
  const toggle = within(element).getByRole('button', { name: 'Note density' })
  const map = element.querySelector('.minimap')!
  vi.spyOn(map, 'getBoundingClientRect').mockReturnValue({ bottom: 500, height: 400 } as DOMRect)
  expect(toggle.getAttribute('aria-pressed')).toBe('false')
  await act(async () => { fireEvent.click(toggle) })
  expect(toggle.getAttribute('aria-pressed')).toBe('true')
  await pointer(map, 'pointerdown', 40, 200)
  await pointer(window, 'pointermove', 40, 300)
  expect(onSeek).not.toHaveBeenCalled()
  await pointer(window, 'pointerup', 40, 300)
  expect(onSeek).toHaveBeenCalledTimes(1)
  const duration = normalizeChart({ bpm: 120, notes }).duration
  expect(onSeek).toHaveBeenCalledWith(duration / 2)
  expect(toggle.getAttribute('aria-pressed')).toBe('true')
  await pointer(map, 'pointerdown', 40, 400)
  await pointer(window, 'pointerup', 40, 400)
  expect(onSeek).toHaveBeenCalledTimes(2)
  expect(onSeek).toHaveBeenLastCalledWith(duration / 4)
  expect(toggle.getAttribute('aria-pressed')).toBe('true')
  await act(async () => { fireEvent.click(toggle) })
  expect(toggle.getAttribute('aria-pressed')).toBe('false')
  expect(onRegionLine).not.toHaveBeenCalled()
})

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

it('restores the selected subdivision when the editor remounts after playtesting', async () => {
  const chart = normalizeChart({ bpm: 120, duration: 5000, notes })
  let playtestSubdivision: number | undefined
  useEditorChart = () => ({
    chart, currentTime: 1000, activeChartId: 'chart', commitEdit: vi.fn(),
    setCurrentTime: vi.fn(), setImprovising: vi.fn(), playtestSubdivision,
    setPlaytestSubdivision: (value: number) => { playtestSubdivision = value },
  })
  const mount = () => act(async () => root.render(<TooltipProvider><ChartEditorPage /></TooltipProvider>))
  await mount()
  fireEvent.keyDown(document.body, { code: 'BracketRight' })
  fireEvent.keyDown(document.body, { code: 'KeyP' })
  fireEvent.click(within(document.body).getByText('Start at current position'))
  await act(async () => root.render(null))
  await mount()
  expect(element.querySelector('.snap-value')?.textContent).toBe('Snap 1/6')
})

async function renderKeyboardEditor(initial: Chart) {
  let chart = initial
  const togglePlay = vi.fn()
  function Editor() {
    const [current, setCurrent] = useState(initial)
    const [currentTime, setCurrentTime] = useState(1000)
    chart = current
    useEditorChart = () => ({
      chart: current, currentTime, setCurrentTime, togglePlay, activeChartId: 'chart', commitEdit: setCurrent,
      commitNotes: (notes: Chart['notes']) => setCurrent(previous => ({ ...previous, notes })),
    })
    return <TooltipProvider><ChartEditorPage /></TooltipProvider>
  }
  await act(async () => root.render(<Editor />))
  return {
    press: (...codes: string[]) => { for (const code of codes) fireEvent.keyDown(document.body, { code }) },
    notes: () => chart.notes,
    effects: () => chart.effects,
    togglePlay,
  }
}

it('places chords, cancels a pending hold and completes a red hold at the new snap interval', async () => {
  const { press, notes } = await renderKeyboardEditor(normalizeChart({ bpm: 120, duration: 5000, notes: [] }))
  expect(element.querySelector<HTMLElement>('.lane-editor')!.style.width).toBe('640px')
  press('KeyD', 'KeyK', 'Digit2', 'KeyF', 'Escape')
  expect(element.querySelector('.hold-pending')).toBeNull()
  expect(notes().map(note => [note.lane, note.time])).toEqual([[0, 1000], [3, 1000]])
  press('KeyR', 'KeyJ', 'BracketRight', 'ArrowUp', 'KeyJ')
  expect(notes()[2]).toMatchObject({ lane: 2, kind: 'hold', time: 1000, red: true })
  expect(notes()[2].endTime).toBeCloseTo(1000 + 500 / 6)
  press('KeyE', 'ArrowDown', 'KeyJ')
  expect(notes()).toHaveLength(2)
})

it('selects a region, mirrors it and deletes it entirely by keyboard', async () => {
  const editor = await renderKeyboardEditor(normalizeChart({ bpm: 120, duration: 5000, notes }))
  editor.press('KeyA', 'Enter', 'ArrowRight', 'ArrowRight', 'Enter', 'KeyM')
  expect(editor.notes().map(note => note.lane)).toEqual([3, 1, 3])
  editor.press('Delete')
  expect(editor.notes().map(note => note.id)).toEqual(['c'])
})

it('keeps off-grid notes safe and ignores lane keys in text fields, dialogs and auto-repeat', async () => {
  const editor = await renderKeyboardEditor(normalizeChart({ bpm: 120, notes: [{ ...notes[0], time: 1020 }] }))
  editor.press('KeyE', 'KeyD', 'Digit1')
  const input = element.appendChild(document.createElement('input'))
  fireEvent.keyDown(input, { code: 'KeyK' })
  fireEvent.keyDown(document.body, { code: 'KeyK', repeat: true })
  fireEvent.keyDown(document.body, { code: 'KeyK', altKey: true })
  editor.press('F1', 'KeyK')
  expect(document.querySelector('[role="dialog"]')?.textContent).toContain('D F J K')
  expect(editor.notes().map(note => note.time)).toEqual([1020])
})

it('nudges selected notes as a unit and preserves HOLD length and lane bounds', async () => {
  const editor = await renderKeyboardEditor(normalizeChart({ bpm: 120, duration: 5000, notes: notes.slice(0, 2) }))
  fireEvent.keyDown(document.body, { key: 'a', ctrlKey: true })
  for (const code of ['ArrowLeft', 'ArrowRight', 'ArrowRight', 'ArrowUp']) {
    fireEvent.keyDown(document.body, { code, shiftKey: true })
  }
  expect(editor.notes().map(note => [note.lane, note.time])).toEqual([[1, 1125], [3, 1625]])
  expect(editor.notes()[1].endTime).toBe(2125)
})

it('keeps undo, snap and effects in the editing rail and opens effects with X', async () => {
  const editor = await renderKeyboardEditor(normalizeChart({ bpm: 120, notes: [] }))
  const rail = within(element.querySelector<HTMLElement>('.editor-action-rail')!)
  for (const name of ['Undo', 'Redo', 'Snap 1/4', 'Effects']) expect(rail.getByRole('button', { name })).toBeTruthy()
  editor.press('BracketRight')
  expect(rail.getByRole('button', { name: 'Snap 1/6' })).toBeTruthy()
  editor.press('KeyX', 'Space')
  expect(within(document.body).getByRole('dialog', { name: 'Effects' })).toBeTruthy()
  expect(editor.togglePlay).not.toHaveBeenCalled()
})

it('toggles transport with Space or Q without stepping or repeating', async () => {
  const editor = await renderKeyboardEditor(normalizeChart({ bpm: 120, notes: [] }))
  editor.press('Space', 'KeyQ')
  fireEvent.keyDown(document.body, { code: 'Space', repeat: true })
  fireEvent.keyDown(element.appendChild(document.createElement('input')), { code: 'Space' })
  expect(editor.togglePlay).toHaveBeenCalledTimes(2)
  editor.press('KeyD')
  expect(editor.notes()[0].time).toBe(1000)
})

it('changes only the playtest rate from the playtest sheet', async () => {
  const editor = await renderKeyboardEditor(normalizeChart({ duration: 5000 }))
  editor.press('KeyP')
  const rates = within(within(document.body).getByRole('group', { name: 'Playtest speed' }))
  expect(rates.getByRole('button', { name: '1×' }).getAttribute('aria-pressed')).toBe('true')
  fireEvent.click(rates.getByRole('button', { name: '0.75×' }))
  const update = setPreferences.mock.lastCall![0]
  expect(update({ playbackRate: 0.5, playtestPlaybackRate: 1 })).toEqual({ playbackRate: 0.5, playtestPlaybackRate: 0.75 })
  expect(editor.togglePlay).not.toHaveBeenCalled()
})

it('reserves the action rail for shared tools and navigates a searchable effects catalog', async () => {
  const editor = await renderKeyboardEditor(normalizeChart({ bpm: 120, duration: 5000, notes: [], effects: [
    { id: 'shake', time: 1000, type: 'trackShake', preset: 'kick', strength: 75 },
  ] }))
  const page = within(document.body)
  expect(element.querySelector('[aria-keyshortcuts="3"], [aria-keyshortcuts="4"]')).toBeNull()
  editor.press('Digit3', 'Enter', 'Digit4', 'Enter', 'Numpad3', 'Enter', 'Numpad4', 'Enter')
  expect(page.queryByRole('dialog')).toBeNull()
  fireEvent.click(page.getByRole('button', { name: 'Effects' }))
  expect(page.queryByRole('button', { name: 'Add shake' })).toBeNull()
  const search = page.getByRole('searchbox')
  fireEvent.change(search, { target: { value: 'shake' } })
  expect(page.queryByRole('button', { name: 'Scroll speed' })).toBeNull()
  fireEvent.click(page.getByRole('button', { name: 'Track shake' }))
  expect(page.getByText('Kick · 75%')).toBeTruthy()
  fireEvent.keyDown(document, { key: 'Escape', code: 'Escape' })
  expect(page.getByRole<HTMLInputElement>('searchbox').value).toBe('shake')
  fireEvent.change(page.getByRole('searchbox'), { target: { value: '' } })
  fireEvent.click(page.getByRole('button', { name: 'Scroll speed' }))
  expect(page.getByText('No speed effects')).toBeTruthy()
  fireEvent.click(page.getByRole('button', { name: 'All effects' }))
  expect(page.getByRole('button', { name: 'Track shake' })).toBeTruthy()
})

it('isolates playing lane sway from the scroll container in both directions', async () => {
  const chart = normalizeChart({ effects: [{ id: 'sway', type: 'trackShake', time: 1000, preset: 'sway', strength: 100 }] })
  for (const time of [999, 1000, 1051, 1205]) {
    await act(async () => root.render(<ChartEditor chart={chart} currentTime={time} subdivision={4} tool="note"
      holdStart={null} selectedIds={new Set()} region={null} isPlaying
      onSeek={vi.fn()} onNotesChange={onNotesChange} onHoldStart={vi.fn()} onSelectionChange={onSelectionChange}
      onRegionLine={onRegionLine} onTempoLine={vi.fn()} onEffectLine={vi.fn()} onEffectEdit={vi.fn()} onZoomChange={vi.fn()} />))
    const clip = element.querySelector<HTMLElement>('.editor-track-space > .editor-shake-clip')!
    const lane = clip.querySelector<HTMLElement>('.lane-editor')!
    expect(clip.style.transform).toBe('')
    if (time === 1000) expect(lane.style.transform).toBe('translate3d(18.00px,0.00px,0)')
    else if (time === 1051) expect(lane.style.transform).toMatch(/^translate3d\(-[\d.]+px,0\.00px,0\)$/)
    else expect(lane.style.transform).toBe('')
  }
})

it('copies a shake on a note, pastes repeatedly and edits a marker independently', async () => {
  const editor = await renderKeyboardEditor(normalizeChart({ bpm: 120, duration: 5000, notes: [notes[0]], effects: [
    { id: 'speed', time: 1000, type: 'scrollSpeed', transition: 'instant', multiplier: 2 },
  ] }))
  const page = within(document.body)
  editor.press('KeyX')
  fireEvent.click(page.getByRole('button', { name: 'Track shake' }))
  fireEvent.click(page.getByRole('button', { name: 'Add shake' }))
  await pointer(element.querySelector('.editor-note')!, 'pointerdown')
  fireEvent.click(page.getByRole('button', { name: 'Sway' }))
  fireEvent.click(page.getByRole('button', { name: '75%' }))
  fireEvent.click(page.getByRole('button', { name: 'Save & copy' }))
  const paste = () => fireEvent.keyDown(document.body, { key: 'v', ctrlKey: true })
  editor.press('ArrowUp')
  paste()
  paste()
  fireEvent.keyDown(document.body, { key: 'c', ctrlKey: true })
  editor.press('ArrowUp')
  paste()
  const events = editor.effects().filter(e => e.type === 'trackShake')
  expect(events.map(e => e.time)).toEqual([1000, 1125, 1250])
  expect(events.every(e => e.strength === 75 && e.preset === 'sway')).toBe(true)
  expect(new Set(events.map(e => e.id)).size).toBe(3)
  expect(editor.notes()).toHaveLength(1)
  expect(editor.effects()[0].type).toBe('scrollSpeed')
  fireEvent.click(page.getAllByRole('button', { name: 'Track shake · Sway · 75%' })[0])
  fireEvent.click(page.getByRole('button', { name: 'Kick' }))
  fireEvent.click(page.getByRole('button', { name: 'Save' }))
  expect(editor.effects().filter(e => e.type === 'trackShake').map(e => e.preset)).toEqual(['kick', 'sway', 'sway'])
  editor.press('Delete')
  expect(editor.effects()).toHaveLength(3)
})

it('draws a snapped ramp from the effects catalog and opens an instant from the rail', async () => {
  const chart = normalizeChart({ bpm: 120, duration: 5000, notes: [], effects: [] })
  const editor = await renderKeyboardEditor(chart)
  const page = within(document.body)
  editor.press('KeyX')
  fireEvent.click(page.getByRole('button', { name: 'Scroll speed' }))
  fireEvent.click(page.getByRole('button', { name: 'Add speed effect' }))
  await pointer(element.querySelector('.edit-lane')!, 'pointerdown', 50, 500 - chart.settings.editorZoom / 2)
  await pointer(window, 'pointermove', 50, 500)
  expect(element.querySelector('.speed-range')).toBeTruthy()
  await pointer(window, 'pointerup', 50, 500)
  fireEvent.click(within(page.getByRole('group', { name: 'Start multiplier' })).getByRole('button', { name: '×2' }))
  fireEvent.click(page.getByRole('button', { name: 'Save' }))
  expect(editor.effects()).toMatchObject([{ time: 1000, endTime: 1500, startMultiplier: 2, multiplier: 1 }])
  expect(page.queryByRole('button', { name: 'Scroll speed' })).toBeNull()
  await pointer(element.querySelector('.effect-marker-rail')!, 'pointerdown', 20, 500 + chart.settings.editorZoom / 2)
  await pointer(window, 'pointerup', 20, 500 + chart.settings.editorZoom / 2)
  expect(page.getByRole('button', { name: 'Instant' }).getAttribute('aria-pressed')).toBe('true')
})

it('sets a speed effect at the snapped cursor with Shift+X and reopens it without duplication', async () => {
  const editor = await renderKeyboardEditor(normalizeChart({ bpm: 120, duration: 5000, notes: [], effects: [] }))
  const page = within(document.body)
  editor.press('ArrowUp')
  for (const multiplier of [2, 4]) {
    fireEvent.keyDown(document.body, { code: 'KeyX', shiftKey: true })
    expect(page.getByRole<HTMLInputElement>('textbox', { name: 'Start (ms)' }).value).toBe('1125')
    fireEvent.click(page.getByRole('button', { name: '×' + multiplier }))
    fireEvent.click(page.getByRole('button', { name: 'Save' }))
    expect(editor.effects()).toMatchObject([{ time: 1125, multiplier }])
  }
})

it('previews scroll effects on the editor grid while keeping stop and resume markers accessible', async () => {
  const chart = normalizeChart({ bpm: 120, duration: 5000, notes: [notes[1]], effects: [
    { id: 'fast', type: 'scrollSpeed', time: 1000, multiplier: 2, transition: 'instant' },
    { id: 'stop', type: 'scrollSpeed', time: 1750, multiplier: 0, transition: 'instant' },
    { id: 'resume', type: 'scrollSpeed', time: 3000, multiplier: 1, transition: 'instant' },
  ] })
  const editor = await renderKeyboardEditor(chart)
  const toggle = within(element).getByRole('button', { name: 'Preview SV' })
  const hold = element.querySelector<HTMLElement>('.editor-note.hold')!
  const zoom = chart.settings.editorZoom
  expect(hold.style.height).toBe(`${zoom / 2 + 12}px`)
  const originalTop = hold.style.top
  fireEvent.click(toggle)
  expect(toggle.getAttribute('aria-pressed')).toBe('true')
  expect(parseFloat(hold.style.top)).toBeCloseTo(500 - zoom * 1.5)
  const markers = element.querySelectorAll<HTMLElement>('.effect-marker-rail .effect-marker')
  expect(markers).toHaveLength(3)
  expect(parseFloat(markers[2].style.top) + 26).toBeLessThanOrEqual(parseFloat(markers[1].style.top))
  await pointer(element.querySelector('.edit-lane')!, 'pointerdown', 50, 500 - zoom)
  expect(editor.notes()).toContainEqual(expect.objectContaining({ lane: 0, time: 1500 }))
  fireEvent.click(toggle)
  expect(hold.style.top).toBe(originalTop)
})
