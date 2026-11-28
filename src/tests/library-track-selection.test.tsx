// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import ChartManagementPage from '@/pages/ChartManagementPage'
import { normalizeManagedChart, type Chart } from '@/features/chart/types'
import { navigate } from '@/app/navigation'

const chart = normalizeManagedChart({ title: 'Track', trackId: 1, tracks: { 5: { difficultyName: 'Nova', level: '12+' } } })
const other = normalizeManagedChart({ title: 'Other' })
const selectChart = vi.fn(async () => false)
const api = {
  chart, selectChart, activeChartId: 'track', libraryReady: true,
  createChart: vi.fn<(chart: Chart) => Promise<string | null>>(), showToast: vi.fn(),
  inspectChart: async () => other,
  charts: ([['track', chart], ['other', other]] as const).map(([id, entry]) => ({
    id: String(id), title: entry.title, artist: entry.artist, coverUrl: '', library: entry.library, noteCount: 0, updatedAt: 0,
  })),
}
const originalLibrary = { chart: api.chart, activeChartId: api.activeChartId, charts: api.charts }

vi.mock('@/features/chart/ChartProvider', () => ({ useChart: () => api }))
vi.mock('@/app/i18n', () => ({ useI18n: () => ({ text: (_zh: string, en: string) => en, locale: 'en', language: 'en' }) }))
vi.mock('@/app/sound', () => ({ useSound: () => ({ play: vi.fn() }) }))
vi.mock('@/features/platform/PlatformProvider', () => ({ usePlatform: () => ({}) }))
vi.mock('@/components/ui/game-select', () => ({ GameSelect: ({ label, value, disabled, options, onValueChange }: {
  label: string; value: string; disabled?: boolean; options: [string, string][]; onValueChange(value: string): void
}) => <select aria-label={label} value={value} disabled={disabled} onChange={event => onValueChange(event.target.value)}>
  {options.map(([id, title]) => <option key={id} value={id}>{title}</option>)}
</select> }))
vi.mock('@/components/PlayerMenu', () => ({ PlayerMenu: () => null }))
vi.mock('@/app/navigation', async importOriginal => ({ ...await importOriginal<typeof import('@/app/navigation')>(), navigate: vi.fn() }))

afterEach(() => {
  cleanup()
  selectChart.mockClear()
  api.createChart.mockReset()
  Object.assign(api, originalLibrary)
  vi.mocked(navigate).mockClear()
  vi.unstubAllGlobals()
})

it('selects a custom chart for editing without changing the background or other songs', async () => {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query !== '(pointer: coarse)' }))
  const { container } = render(<ChartManagementPage onSettings={() => {}} />)

  const page = container.querySelector<HTMLElement>('.chart-management-page')!
  const scene = page.getAttribute('style')
  const selection = screen.getByRole('combobox', { name: 'Select chart' }) as HTMLSelectElement
  expect(selection.value).toBe('1')
  expect(within(selection).getByRole('option', { name: /Nova.*12\+/ })).toBeTruthy()
  fireEvent.change(selection, { target: { value: '5' } })
  expect(selection.value).toBe('5')
  expect(page.getAttribute('style')).toBe(scene)
  expect(selectChart).not.toHaveBeenCalled()

  fireEvent.click(screen.getByRole('button', { name: 'Edit info' }))
  const dialog = screen.getByRole('dialog', { name: 'Edit chart information' })
  expect((within(dialog).getByRole('textbox', { name: 'Difficulty name (optional)' }) as HTMLInputElement).value).toBe('Nova')
  expect((within(dialog).getByRole('textbox', { name: 'Level (optional)' }) as HTMLInputElement).value).toBe('12+')
  fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))

  fireEvent.click(screen.getByRole('button', { name: /Open editor/ }))
  expect(selectChart).toHaveBeenCalledWith('track', 5)
  await waitFor(() => expect((screen.getByRole('button', { name: /Open editor/ }) as HTMLButtonElement).disabled).toBe(false))
  fireEvent.doubleClick(screen.getByRole('option', { name: /Other/ }))
  expect(selectChart).toHaveBeenLastCalledWith('other', undefined)
})

it('opens a source-only new song dialog and dismisses it through mobile Back', async () => {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(pointer: coarse)' }))
  render(<ChartManagementPage onSettings={() => {}} />)
  fireEvent.click(screen.getByRole('button', { name: 'New song' }))

  const dialog = screen.getByRole('dialog', { name: 'New song' })
  expect(within(dialog).getByRole('button', { name: 'Choose audio file' })).toBeTruthy()
  expect(within(dialog).queryByRole('button', { name: 'Import from YouTube' })).toBeNull()
  expect(within(dialog).queryByRole('textbox')).toBeNull()
  expect(document.activeElement).toBe(dialog)
  await waitFor(() => expect(window.history.state?.moonweaveMobileBack).toBe(true))

  const back = () => act(async () => {
    const popped = new Promise<void>((resolve) => window.addEventListener('popstate', () => resolve(), { once: true }))
    window.history.back()
    await popped
  })

  await back()
  expect(screen.queryByRole('dialog', { name: 'New song' })).toBeNull()
})

it('creates from a local file and opens its library detail without navigating to the editor', async () => {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(max-width: 760px)' }))
  api.createChart.mockImplementation(async next => {
    api.chart = normalizeManagedChart(next)
    api.activeChartId = 'imported-song'
    api.charts = [{ ...api.charts[0], id: api.activeChartId, title: next.title }, ...api.charts]
    return api.activeChartId
  })
  const { container } = render(<ChartManagementPage onSettings={() => {}} />)
  fireEvent.click(screen.getByRole('button', { name: 'New song' }))
  const dialog = screen.getByRole('dialog', { name: 'New song' })
  const file = new File(['audio'], 'Local track.mp3', { type: 'audio/mpeg' })
  fireEvent.change(dialog.querySelector('input[type=file]')!, { target: { files: [file] } })

  await screen.findByRole('heading', { name: 'Local track' })
  expect(api.createChart).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ title: 'Local track' }), { audio: file })
  expect(container.querySelector('.chart-management-page')?.getAttribute('data-detail')).toBe('true')
  expect(screen.queryByRole('dialog', { name: 'New song' })).toBeNull()
  expect(navigate).not.toHaveBeenCalled()
})
