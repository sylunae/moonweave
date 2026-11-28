import { normalizeEffects, type ChartEffect } from './effects/scrollSpeed'
import { libraryMetadata } from './libraryMetadata'
import { currentText } from '../../app/currentText'
import { normalizeNoteAnimation, type NoteAnimation } from './effects/noteAnimation'

export type NoteKind = 'note' | 'hold'
export type ToolMode = NoteKind | 'delete' | 'region' | 'tempo' | 'effect'

export interface ChartNote {
  id: string
  lane: number
  time: number
  endTime?: number
  kind: NoteKind
  /** Omitted in legacy charts; red zones may overlap ordinary notes. */
  red?: boolean
  animation?: NoteAnimation
  visualOnly?: boolean
  disabled?: boolean
}

export interface ChartSettings {
  editorZoom: number
  editorLaneWidthPercent?: number
}

export const EDITOR_LANE_WIDTH = { min: 50, max: 100, default: 100, step: 5 } as const

export interface BpmChange {
  time: number
  bpm: number
}

export interface ChartTrack {
  difficultyName?: string
  level?: string
  notes: ChartNote[]
  effects: ChartEffect[]
  /** Recent AI batch IDs; restored together with notes when undoing. */
  aiImportHistory: string[]
}

export interface Chart extends ChartTrack {
  library?: import('./libraryMetadata').LibraryMetadata
  /** The selected chart uses the top-level track fields for playback and editing. */
  trackId?: number
  tracks?: Record<number, ChartTrack>
  version: 1
  title: string
  artist: string
  audioPath: string
  audioName: string
  backgroundPath: string
  backgroundName: string
  backgroundType: 'image' | 'video' | ''
  backgroundVideoStartTime: number
  coverPath: string
  coverName: string
  bpm: number
  bpmChanges: BpmChange[]
  offset: number
  duration: number
  settings: ChartSettings
}

export const DEFAULT_CHART: Chart = {
  version: 1,
  title: 'Untitled constellation',
  artist: '',
  audioPath: '',
  audioName: '',
  backgroundPath: '',
  backgroundName: '',
  backgroundType: '',
  backgroundVideoStartTime: 0,
  coverPath: '',
  coverName: '',
  bpm: 120,
  bpmChanges: [],
  effects: [],
  offset: 0,
  duration: 120000,
  notes: [],
  aiImportHistory: [],
  settings: { editorZoom: 230, editorLaneWidthPercent: EDITOR_LANE_WIDTH.default },
}

function trackMetadata({ difficultyName, level }: TrackInput) {
  const name = typeof difficultyName === 'string' ? difficultyName.trim().slice(0, 100) : ''
  const grade = typeof level === 'string' ? level.trim().slice(0, 100) : ''
  return { ...(name && { difficultyName: name }), ...(grade && { level: grade }) }
}

type TrackInput = Partial<ChartTrack> & { animations?: unknown }

function normalizeTrack(value: TrackInput): ChartTrack {
  const { animations } = value
  const legacyAnimations = new Map<string, unknown>()
  if (Array.isArray(animations)) {
    for (const animation of animations) {
      if (typeof animation?.id === 'string' && !legacyAnimations.has(animation.id) && normalizeNoteAnimation(animation)) {
        legacyAnimations.set(animation.id, animation)
      }
    }
  }
  const notes = Array.isArray(value.notes) ? value.notes.filter((note): note is ChartNote => {
    if (!note || typeof note !== 'object') return false
    const candidate = note as Partial<ChartNote>
    return typeof candidate.id === 'string'
      && Number.isFinite(candidate.lane) && candidate.lane! >= 0 && candidate.lane! <= 3
      && Number.isFinite(candidate.time) && candidate.time! >= 0
      && (candidate.kind === 'note' || candidate.kind === 'hold')
      && (candidate.kind !== 'hold' || (Number.isFinite(candidate.endTime) && candidate.endTime! > candidate.time!))
  }).map((note) => {
    const { red, animation, animationId, visualOnly, disabled, ...rest } = note as ChartNote & { animationId?: string }
    const motion = normalizeNoteAnimation(animation) ?? normalizeNoteAnimation(legacyAnimations.get(animationId ?? ''))
    return { ...rest, lane: Math.round(note.lane), ...(red === true ? { red: true } : {}),
      ...(motion && { animation: motion }), ...(visualOnly === true ? { visualOnly } : {}), ...(disabled === true ? { disabled } : {}) }
  }) : []
  return {
    ...trackMetadata(value), notes, effects: normalizeEffects(value.effects),
    aiImportHistory: Array.isArray(value.aiImportHistory) ? value.aiImportHistory.filter((id): id is string => typeof id === 'string' && id.length > 0 && id.length <= 128).slice(-200) : [],
  }
}

const legacyNames = ['EASY', 'NORMAL', 'HARD', 'EXPERT']
const validTrackId = (id: number) => Number.isInteger(id) && id > 0 && id <= 0xfffffffe

export function normalizeChart(input: unknown): Chart {
  if (!input || typeof input !== 'object') throw new Error(currentText('谱面文件格式无效', 'Invalid chart file format'))
  const { tracks: rawTracks, trackId: rawId, library, difficultyName, level, animations, ...value } = input as Partial<Chart> & {
    animations?: unknown
    library?: { levels?: unknown[]; tier?: unknown }
  }
  const legacy = rawId === undefined && (Array.isArray(library?.levels) || Object.hasOwn(rawTracks ?? {}, '0'))
  const levels = legacyNames.map((_, index) => Math.max(0, Math.min(99, Math.round(Number(library?.levels?.[index]) || 0))))
  const previousIndex = Number(library?.tier)
  const firstLevel = levels.findIndex(Boolean)
  const legacyIndex = Number.isInteger(previousIndex) && levels[previousIndex] ? previousIndex : (firstLevel < 0 ? 1 : firstLevel)
  const trackId = legacy ? legacyIndex + 1 : validTrackId(rawId ?? 0) ? rawId! : 1
  const legacyMetadata = (track: ChartTrack, index: number) => {
    if (!track.notes.length && !track.effects.length && !track.aiImportHistory.length && levels[index] <= 1) return {}
    return { difficultyName: legacyNames[index], ...(levels[index] > 0 && { level: String(levels[index]) }) }
  }
  const active = normalizeTrack({ ...value, difficultyName, level, animations })
  const tracks: Record<number, ChartTrack> = {}
  for (const [key, track] of Object.entries(rawTracks ?? {})) {
    const index = Number(key)
    const id = legacy ? index + 1 : index
    if (String(index) !== key || !validTrackId(id) || id === trackId || (legacy && id > legacyNames.length) || !track || typeof track !== 'object') continue
    const normalized = normalizeTrack(track)
    const metadata = legacy ? legacyMetadata(normalized, index) : {}
    if (!legacy || Object.keys(metadata).length) tracks[id] = { ...normalized, ...metadata }
  }
  if (legacy) levels.forEach((level, index) => {
    const id = index + 1
    if (id !== trackId && level > 1 && !tracks[id]) {
      tracks[id] = { notes: [], effects: [], aiImportHistory: [], difficultyName: legacyNames[index], level: String(level) }
    }
  })
  const settings: Partial<ChartSettings> = value.settings && typeof value.settings === 'object' ? value.settings : {}
  const laneWidth = settings.editorLaneWidthPercent
  const bpmChanges = Array.isArray(value.bpmChanges)
    ? [...new Map(value.bpmChanges.flatMap((change) => {
      if (!change || typeof change !== 'object') return []
      const candidate = change as Partial<BpmChange>
      if (!Number.isFinite(candidate.time) || candidate.time! < 0 || !Number.isFinite(candidate.bpm) || candidate.bpm! < 20 || candidate.bpm! > 400) return []
      const normalized: BpmChange = { time: candidate.time!, bpm: candidate.bpm! }
      return [[normalized.time, normalized] as const]
    })).values()].sort((a, b) => a.time - b.time)
    : []
  return {
    ...DEFAULT_CHART, ...value, version: 1,
    ...(library && { library: libraryMetadata(library) }),
    trackId,
    ...(Object.keys(tracks).length > 0 && { tracks }),
    ...active,
    ...(legacy && legacyMetadata(active, legacyIndex)),
    title: typeof value.title === 'string' ? value.title : DEFAULT_CHART.title,
    artist: typeof value.artist === 'string' ? value.artist : '',
    audioPath: typeof value.audioPath === 'string' ? value.audioPath : '',
    audioName: typeof value.audioName === 'string' ? value.audioName : '',
    backgroundPath: typeof value.backgroundPath === 'string' ? value.backgroundPath : '',
    backgroundName: typeof value.backgroundName === 'string' ? value.backgroundName : '',
    backgroundType: value.backgroundType === 'image' || value.backgroundType === 'video' ? value.backgroundType : '',
    backgroundVideoStartTime: Number.isFinite(value.backgroundVideoStartTime) ? value.backgroundVideoStartTime! : 0,
    coverPath: typeof value.coverPath === 'string' ? value.coverPath : '',
    coverName: typeof value.coverName === 'string' ? value.coverName : '',
    bpm: Number.isFinite(value.bpm) && value.bpm! >= 20 && value.bpm! <= 400 ? value.bpm! : DEFAULT_CHART.bpm,
    bpmChanges,
    offset: Number.isFinite(value.offset) ? value.offset! : 0,
    duration: Number.isFinite(value.duration) && value.duration! > 0 ? value.duration! : DEFAULT_CHART.duration,
    settings: {
      editorZoom: Number.isFinite(settings.editorZoom) ? Math.max(90, Math.min(1320, settings.editorZoom!)) : DEFAULT_CHART.settings.editorZoom,
      editorLaneWidthPercent: typeof laneWidth === 'number' && Number.isFinite(laneWidth)
        ? Math.max(EDITOR_LANE_WIDTH.min, Math.min(EDITOR_LANE_WIDTH.max, Math.round(laneWidth)))
        : EDITOR_LANE_WIDTH.default,
    },
  }
}

export function normalizeManagedChart(input: unknown): Chart {
  const chart = normalizeChart(input)
  return { ...chart, library: libraryMetadata(chart.library) }
}
