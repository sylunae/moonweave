// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { fireEvent, within } from '@testing-library/react'
import NotePropertiesPanel from '@/features/chart/effects/NotePropertiesPanel'
import { expect, it, vi } from 'vitest'
import { ChartProvider, useChart } from '@/features/chart/ChartProvider'
import { createChartPackage } from '@/features/chart/chartPackage'
import { normalizeChart } from '@/features/chart/types'
import { retimeInitialBpm } from '@/features/chart/tempoMap'
import { mergeRecording } from '@/features/chart/improvisation'
import { motionPreset } from '@/features/chart/effects/noteAnimation'

const dependencies = vi.hoisted(() => ({ setPreferences: vi.fn(), writeWebChart: vi.fn(async () => ({ updatedAt: 1 })) }))
vi.mock('@/app/preferences', () => ({ usePreferences: () => ({ preferences: { language: 'en' }, setPreferences: dependencies.setPreferences }), migrateLegacyChartPreferences: vi.fn() }))
vi.mock('@/features/chart/webLibrary', () => ({
  listWebCharts: async () => [{ id: 'test-chart', updatedAt: 1, chart: { bpm: 120, title: 'Original' } }],
  readWebChart: async () => ({ id: 'test-chart', chart: { bpm: 120, title: 'Original' } }),
  writeWebChart: dependencies.writeWebChart, deleteWebChart: vi.fn(),
}))
vi.mock('@/features/chart/BpmDetectionDialog', () => ({ BpmDetectionDialog: () => null }))

it('opens the chart document picker immediately and reserves media selection for the legacy action', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  const pickers: HTMLInputElement[] = []
  const click = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(function (this: HTMLInputElement) {
    pickers.push(this)
    this.dispatchEvent(new Event('cancel'))
  })
  const root = createRoot(document.createElement('div'))
  let context!: ReturnType<typeof useChart>
  function Harness() { context = useChart(); return null }
  try {
    await act(async () => root.render(<ChartProvider><Harness /></ChartProvider>))
    dependencies.writeWebChart.mockClear()

    const importing = context.importChart()
    expect(click).toHaveBeenCalledOnce()
    const [primary] = pickers
    expect(primary.accept.split(',')).toEqual(['.mwchart', '.zip', 'application/zip', 'application/json', '.json'])
    expect(primary.multiple).toBe(false)
    await expect(importing).resolves.toBeNull()

    await expect(context.importChart(true)).resolves.toBeNull()
    const [, legacy] = pickers
    expect(legacy.accept.split(',')).toEqual(expect.arrayContaining(['.json', 'audio/*', 'image/png', 'video/mp4']))
    expect(legacy.multiple).toBe(true)
    expect(dependencies.writeWebChart).not.toHaveBeenCalled()
  } finally {
    await act(async () => root.unmount())
    pause.mockRestore()
    click.mockRestore()
  }
})

it('imports ZIP and JSON charts without the secure-context randomUUID API', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const zipChart = normalizeChart({ title: 'ZIP chart' })
  const jsonChart = normalizeChart({ title: 'JSON chart' })
  const zipBytes = await createChartPackage(zipChart, {})
  const files = [
    Object.assign(new File([], 'song.zip'), { arrayBuffer: async () => new Uint8Array(zipBytes).buffer }),
    Object.assign(new File([], 'song.json'), { text: async () => JSON.stringify(jsonChart) }),
  ]
  const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  const click = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(function (this: HTMLInputElement) {
    Object.defineProperty(this, 'files', { value: [files.shift()] })
    this.dispatchEvent(new Event('change'))
  })
  vi.stubGlobal('crypto', { getRandomValues: crypto.getRandomValues.bind(crypto) })
  const root = createRoot(document.createElement('div'))
  let context!: ReturnType<typeof useChart>
  function Harness() { context = useChart(); return null }
  try {
    await act(async () => root.render(<ChartProvider><Harness /></ChartProvider>))
    const ids = new Set<string | null>()
    for (const { title } of [zipChart, jsonChart]) {
      let id: string | null = null
      await act(async () => { id = await context.importChart() })
      expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
      expect(context.activeChartId).toBe(id)
      expect(dependencies.writeWebChart).toHaveBeenLastCalledWith(id, expect.objectContaining({ title }), expect.anything())
      ids.add(id)
    }
    expect(ids.size).toBe(2)
  } finally {
    await act(async () => root.unmount())
    pause.mockRestore()
    click.mockRestore()
    vi.unstubAllGlobals()
    dependencies.writeWebChart.mockClear()
  }
})

it('shares song audio and tempo across any number of independently named charts', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL() { return 'blob:test-song' }
    static revokeObjectURL() {}
  })
  const root = createRoot(document.createElement('div'))
  let context!: ReturnType<typeof useChart>
  function Harness() { context = useChart(); return null }
  try {
    await act(async () => root.render(<ChartProvider><Harness /></ChartProvider>))
    dependencies.writeWebChart.mockClear()
    const initial = normalizeChart({ title: 'Song' })
    expect(await context.createChart(initial, {})).toBeNull()
    expect(dependencies.writeWebChart).not.toHaveBeenCalled()

    const audio = new File(['audio'], 'song.ogg', { type: 'audio/ogg' })
    const cover = new File(['cover'], 'cover.png', { type: 'image/png' })
    let id = ''
    await act(async () => { id = (await context.createChart(initial, { audio, cover }))! })
    expect(context.chart.library).toMatchObject({ status: 'draft' })
    expect(context.chart.tracks).toBeUndefined()
    expect(dependencies.writeWebChart).toHaveBeenLastCalledWith(id, expect.objectContaining({ audioName: 'song.ogg', coverName: 'cover.png' }), { audio, cover })

    const trackIds = [1, 2, 3, 4, 5]
    for (const trackId of trackIds) {
      if (trackId !== 1) await act(async () => { expect(await context.addChartTrack(id)).toBe(trackId) })
      expect(context.chart.notes).toEqual([])
      expect(context.chart.difficultyName).toBeUndefined()
      expect(context.chart.level).toBeUndefined()
      await act(async () => context.commitNotes([{ id: String(trackId), kind: 'note', lane: 0, time: 2000 }]))
    }
    await act(async () => {
      const chart = retimeInitialBpm(context.chart, 240)
      await context.saveChartInfo(id, { ...chart, title: 'Renamed', difficultyName: 'Encore', level: '15+' }, {})
    })
    for (const trackId of trackIds) {
      await act(async () => { await context.selectChart(id, trackId) })
      expect(context.chart).toMatchObject({
        title: 'Renamed', bpm: 240, audioName: 'song.ogg', coverName: 'cover.png',
        trackId,
        notes: [{ id: String(trackId), lane: 0, time: 1000 }],
      })
      expect(context.chart.difficultyName).toBe(trackId === 5 ? 'Encore' : undefined)
    }
    const firstNotes = context.chart.tracks![1].notes
    expect(await context.importNotes(firstNotes, id, 2)).toBe('stale')
    await act(async () => { expect(await context.importNotes(firstNotes, id, 5)).toBe('saved') })
    expect(context.chart.notes).toEqual(firstNotes)
    expect(context.chart.tracks?.[1].notes).toEqual(firstNotes)
    expect(context.chart).toMatchObject({ title: 'Renamed', bpm: 240, audioName: 'song.ogg', coverName: 'cover.png' })
    expect(dependencies.writeWebChart).toHaveBeenLastCalledWith(id, expect.objectContaining({ notes: firstNotes }), expect.anything())
    await act(async () => context.undo())
    expect(context.chart.notes).toEqual([{ id: '5', kind: 'note', lane: 0, time: 1000 }])
    await act(async () => { expect(await context.deleteChartTrack(id, 5)).toBe(true) })
    expect(context.chart.trackId).toBe(1)
    expect(context.chart.audioName).toBe('song.ogg')
    expect(context.chart.tracks?.[5]).toBeUndefined()
    await act(async () => {
      const added = await Promise.all([context.addChartTrack(id), context.addChartTrack(id)])
      expect(new Set(added).size).toBe(2)
      expect(added).not.toContain(null)
    })
    expect(Object.keys(context.chart.tracks!)).toHaveLength(5)
  } finally {
    await act(async () => root.unmount())
    pause.mockRestore()
    vi.unstubAllGlobals()
    dependencies.writeWebChart.mockClear()
  }
})

it('undoes and redoes BPM, notes, effects and linked retiming as atomic edits', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  const element = document.createElement('div'); document.body.appendChild(element)
  const root = createRoot(element)
  let context: ReturnType<typeof useChart>
  function Harness() { context = useChart(); return null }
  try {
    await act(async () => { root.render(<ChartProvider><Harness /></ChartProvider>) })
    expect(context!.activeChartId).toBe('test-chart')
    await act(async () => context!.commitEdit((chart) => ({ ...chart, ...normalizeChart({ ...chart,
      notes: [{ id: 'note', lane: 0, time: 2000, kind: 'note', animation: motionPreset('rebound', 4) }],
      effects: [{ id: 'speed', type: 'scrollSpeed', time: 2000, endTime: 4000, multiplier: 0, transition: 'linear' }],
    }) })))
    await act(async () => context!.commitEdit((chart) => retimeInitialBpm(chart, 240)))
    expect(context!.chart.effects[0]).toMatchObject({ time: 1000, endTime: 2000 })
    expect(context!.historyLength).toBe(2)
    await act(async () => context!.setChart((chart) => ({ ...chart, title: 'Renamed' })))
    await act(async () => context!.undo())
    expect(context!.chart.bpm).toBe(120)
    expect(context!.chart.notes[0].time).toBe(2000)
    expect(context!.chart.effects[0]).toMatchObject({ time: 2000, endTime: 4000 })
    expect(context!.chart.title).toBe('Renamed')
    await act(async () => context!.redo())
    expect(context!.chart.notes[0].time).toBe(1000)
    expect(context!.chart.effects[0]).toMatchObject({ time: 1000, endTime: 2000 })
    await act(async () => context!.undo())
    await act(async () => context!.commitNotes([]))
    expect(context!.futureLength).toBe(0)
    await act(async () => context!.undo())
    expect(context!.chart.notes[0].time).toBe(2000)
    const animatedNotes = context!.chart.notes
    await act(async () => context!.commitEdit(chart => ({ ...chart, notes: chart.notes.map(({ animation: _, ...note }) => note) })))
    expect(context!.chart.notes[0].animation).toBeUndefined()
    await act(async () => context!.undo())
    expect(context!.chart.notes).toEqual(animatedNotes)
    expect(context!.chart.notes[0].animation).toEqual(motionPreset('rebound', 4))
    await act(async () => context!.redo())
    expect(context!.chart.notes[0].animation).toBeUndefined()
    expect(dependencies.writeWebChart).not.toHaveBeenCalled()
  } finally {
    await act(async () => root.unmount())
    element.remove(); pause.mockRestore()
  }
})

it('formats beat inputs without quantizing a template and undoes the whole selection in one step', async () => {
  const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  const scroll = Element.prototype.scrollIntoView
  Element.prototype.scrollIntoView = vi.fn()
  const element = document.createElement('div')
  document.body.appendChild(element)
  const root = createRoot(element)
  let context!: ReturnType<typeof useChart>
  function Harness() {
    context = useChart()
    return context.chart.notes.length ? <NotePropertiesPanel notes={context.chart.notes} /> : null
  }
  try {
    await act(async () => root.render(<ChartProvider><Harness /></ChartProvider>))
    const beat = 269.49999999999994
    const animation = motionPreset('brake', beat - 1)
    await act(async () => context.commitNotes([
      { id: 'a', lane: 0, time: (beat - 1) * 500, kind: 'note', animation },
      { id: 'b', lane: 1, time: 277 * 500, kind: 'note', animation },
    ]))
    const before = context.chart.notes
    const panel = within(element)
    expect(panel.getByLabelText<HTMLInputElement>('Beat · 1').value).toBe('266.5')
    fireEvent.keyDown(panel.getByRole('combobox', { name: 'Effect templates' }), { key: 'ArrowDown' })
    fireEvent.click(within(document.body).getByRole('option', { name: 'Time rewind' }))
    expect(['Start beat', 'Turn beat', 'Sync beat', 'Rewind from beat'].map(name =>
      panel.getByLabelText<HTMLInputElement>(name).value)).toEqual(['253.5', '265.5', '269.5', '278'])
    const sync = panel.getByLabelText('Sync beat')
    fireEvent.change(sync, { target: { value: '269.50' } })
    fireEvent.click(panel.getByRole('button', { name: 'Generate keyframes' }))
    const after = context.chart.notes
    expect(context.historyLength).toBe(2)
    for (const note of after) expect(note.animation?.keys.visualBeat?.[2]).toMatchObject({ at: beat - 1, value: beat - 1 })
    const track = within(panel.getByRole('region', { name: 'Visual time (beats)' }))
    expect(track.getByLabelText<HTMLInputElement>('Beat · 1').value).toBe('253.5')
    const visual = track.getByLabelText<HTMLInputElement>('Visual beat · 3')
    expect(visual.value).toBe('269.5')
    fireEvent.change(visual, { target: { value: '269.50' } })
    fireEvent.blur(visual)
    expect(context.historyLength).toBe(2)
    await act(async () => context.undo())
    expect(context.chart.notes).toEqual(before)
    await act(async () => context.redo())
    expect(context.chart.notes).toEqual(after)
    const source = track.getByLabelText<HTMLInputElement>('Visual beat · 1')
    fireEvent.change(source, { target: { value: '506 2/3' } })
    fireEvent.blur(source)
    expect(source.value).toBe('506 2/3')
    expect(context.chart.notes[0].animation?.keys.visualBeat?.[0].value).toBe(505 + 2 / 3)
    const rewind = context.chart.notes
    fireEvent.keyDown(panel.getByRole('combobox', { name: 'Effect templates' }), { key: 'ArrowDown' })
    fireEvent.click(within(document.body).getByRole('option', { name: 'Quantization' }))
    fireEvent.click(panel.getByRole('button', { name: 'Generate keyframes' }))
    const combined = context.chart.notes
    expect(combined[0].animation?.refresh).toBe(combined[1].animation?.refresh)
    expect(combined[0].animation?.refresh?.[0].length).toBeGreaterThan(8)
    expect(combined[0].animation?.keys).toEqual(rewind[0].animation?.keys)
    await act(async () => context.undo())
    expect(context.chart.notes).toEqual(rewind)
    await act(async () => context.redo())
    expect(context.chart.notes).toEqual(combined)
  } finally {
    await act(async () => root.unmount())
    element.remove()
    pause.mockRestore()
    Element.prototype.scrollIntoView = scroll
  }
})

it('saves an improvised take as one undoable edit and flushes the committed chart immediately', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  const element = document.createElement('div'); document.body.appendChild(element)
  const root = createRoot(element)
  let context: ReturnType<typeof useChart>
  function Harness() { context = useChart(); return null }
  try {
    await act(async () => root.render(<ChartProvider><Harness /></ChartProvider>))
    await act(async () => context!.commitNotes([{ id: 'original', kind: 'hold', lane: 0, time: 500, endTime: 1500 }]))
    const original = context!.chart.notes
    const take = [{ id: 'recorded', kind: 'note' as const, lane: 0, time: 1000 }, { id: 'free', kind: 'note' as const, lane: 1, time: 1000 }]
    dependencies.writeWebChart.mockClear()
    await act(async () => {
      context!.commitEdit((chart) => ({ ...chart, notes: mergeRecording(chart.notes, take, true) }))
      expect(await context!.flushActiveChart()).toBe(true)
    })
    expect(context!.historyLength).toBe(2)
    expect(context!.chart.notes).toEqual(take)
    expect(dependencies.writeWebChart).toHaveBeenLastCalledWith('test-chart', expect.objectContaining({ notes: take }), expect.anything())
    await act(async () => context!.undo())
    expect(context!.chart.notes).toEqual(original)
    await act(async () => context!.redo())
    expect(context!.chart.notes).toEqual(take)
  } finally {
    await act(async () => root.unmount())
    element.remove(); pause.mockRestore()
    dependencies.writeWebChart.mockClear()
  }
})
