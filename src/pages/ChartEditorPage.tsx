import { PLAYBACK_RATES, PlaytestRate } from '@/features/playtest/PlaytestRate'
import { ShakeDialog } from '@/features/chart/effects/ShakeDialog'
import type { TrackShake } from '@/features/chart/effects/trackShake'
import { EffectsModule, formatBeat, useEffectsEditor } from '@/features/chart/effects/EffectsModule'
import { normalizeEffects } from '@/features/chart/effects/scrollSpeed'
import { shiftChartOffset } from '@/features/chart/editHistory'
import { backgroundVideoPreviewCopy, bpmDetectionCopy, editorEffects, shakeCopy, editorLaneKeys, editorShortcutCopy, editorTraceCopy, improvisationCopy, noteImportTitle, notePropertiesCopy, redZoneCopy } from '@/config/app'
import { lazy, Suspense, useCallback, useEffect, useEffectEvent, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import {
  ArrowLeft, BookOpen, ClipboardPaste, Copy, FlipHorizontal2, Gamepad2, Gauge, ImagePlus, Keyboard, Ellipsis, Diamond,
  Music2, Pause, Play, Plus, Redo2, ScanSearch, SlidersHorizontal, Trash2,
  Undo2, Upload, X, Sparkles, FileUp,
} from 'lucide-react'
import { navigate } from '@/app/navigation'
import { isTouchWeb, useMobileBack } from '@/app/mobileBack'
import { useI18n } from '@/app/i18n'
import { EDITOR_LANE_WIDTH, usePreferences } from '@/app/preferences'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { GameButton } from '@/components/ui/game-controls'
import { Input } from '@/components/ui/input'
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { Slider } from '@/components/ui/slider'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuShortcut, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { EditorButton, EditorShortcuts, SnapControl, stepSubdivision, TrackWidthMenu, type Subdivision } from '@/features/chart/EditorControls'
import { AudioFileLocation } from '@/features/chart/AudioFileLocation'
import { BackgroundVideoPreview } from '@/features/chart/BackgroundVideoPreview'
import { ChartEditor, type ChartEditorHandle } from '@/features/chart/ChartEditor'
import { useChart } from '@/features/chart/ChartProvider'
import { copyChartSelection, mapChartSelection, readChartClipboard } from '@/features/chart/chartClipboard'
import { ChartTrackFields } from '@/features/chart/ChartTrackFields'
import { activeTrackId } from '@/features/chart/chartTracks'
import { adjacentBeatLine, bpmAtTime, retimeInitialBpm, snapToBeatLine } from '@/features/chart/tempoMap'
import type { ChartNote, NoteKind, ToolMode } from '@/features/chart/types'

const NoteImportDialog = lazy(() => import('@/features/chart/NoteImportDialog'))
const NotePropertiesPanel = lazy(() => import('@/features/chart/effects/NotePropertiesPanel'))
// Leave room for the overview, tool column, gaps and the inspector (24vw, capped at 360px).
const inspectorQuery = (width: number) => {
  const stage = width + 296
  const breakpoint = Math.max(1024, Math.ceil(stage + clamp(stage * 0.24 / 0.76, 280, 360)) - 1)
  return `(max-width: ${breakpoint}px)`
}
const BPM_MIN = 20
const BPM_MAX = 400
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))
const formatTime = (milliseconds: number) => {
  const total = Math.max(0, milliseconds) / 1000
  return `${Math.floor(total / 60)}:${Math.floor(total % 60).toString().padStart(2, '0')}.${Math.floor((total % 1) * 1000).toString().padStart(3, '0')}`
}
const notesInRegion = (notes: ChartNote[], start: number, end: number) => notes.filter((note) => note.time >= start && (note.endTime ?? note.time) <= end)

function commitFocusedNoteProperty() {
  const focused = document.activeElement
  if (focused instanceof HTMLInputElement && focused.closest('.note-properties')) focused.blur()
}

const playCopyConfirmation = () => {
  try {
    const context = new AudioContext()
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    oscillator.type = 'sine'
    oscillator.frequency.setValueAtTime(1174, context.currentTime)
    gain.gain.setValueAtTime(0.0001, context.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.12, context.currentTime + 0.01)
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.14)
    oscillator.connect(gain).connect(context.destination)
    oscillator.start()
    oscillator.stop(context.currentTime + 0.15)
    window.setTimeout(() => void context.close(), 180)
  } catch { /* Audio feedback is optional. */ }
}

export default function ChartEditorPage() {
  const { text } = useI18n()
  const {
    playtestSubdivision, setPlaytestSubdivision,
    chart, setChart, setImprovising, commitEdit, activeChartId, storageStatus, audioRef, editorOutput, downloadEditorTrace, audioUrl, backgroundUrl, coverUrl, currentTime, setCurrentTime, setPlaybackRate,
    isPlaying, historyLength, futureLength, commitNotes, undo, redo, flushActiveChart, togglePlay,
    chooseAudio, detectCurrentBpm, detectingBpm, chooseBackground, removeBackground, chooseCover, removeCover, showToast,
  } = useChart()
  const locateAudioFile = window.sylunae?.platform === 'electron' ? window.moonweave?.audioFileLocation : undefined
  const leaveEditor = () => { void flushActiveChart().finally(() => navigate('manage')) }
  useMobileBack(true, activeChartId ? leaveEditor : () => navigate('manage'))
  const { preferences, setPreferences } = usePreferences()
  const playbackRate = preferences.playbackRate
  const editorRef = useRef<ChartEditorHandle>(null)
  const playbackLifetime = useRef<AbortController | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    playbackLifetime.current = controller
    return () => controller.abort()
  }, [])
  const [subdivision, setSubdivision] = useState<Subdivision>(playtestSubdivision ?? 4)
  const toggleEditorPlay = useCallback(() => {
    editorRef.current?.flushSeek()
    return togglePlay(playbackRate, subdivision, playbackLifetime.current?.signal)
  }, [playbackRate, subdivision, togglePlay])
  const [noteKind, setNoteKind] = useState<NoteKind>('note')
  const [action, setAction] = useState<Exclude<ToolMode, NoteKind> | null>(null)
  const tool = action ?? noteKind
  const [redMode, setRedMode] = useState(false)
  const [noteImportOpen, setNoteImportOpen] = useState(false)
  const drawerQuery = inspectorQuery(preferences.editorLaneWidthPx)
  const [propertiesInDrawer, setPropertiesInDrawer] = useState(() => window.matchMedia?.(drawerQuery).matches ?? false)
  const trackId = activeTrackId(chart)
  const [propertiesTarget, setPropertiesTarget] = useState<{ chartId: string; trackId: number } | null>(null)
  const propertiesOpen = propertiesInDrawer && propertiesTarget?.chartId === activeChartId && propertiesTarget.trackId === trackId
  useEffect(() => {
    const viewport = window.matchMedia?.(drawerQuery)
    if (!viewport) return
    const changeLayout = ({ matches }: MediaQueryListEvent) => {
      commitFocusedNoteProperty()
      setPropertiesInDrawer(matches)
      setPropertiesTarget(null)
    }
    setPropertiesInDrawer(viewport.matches)
    viewport.addEventListener?.('change', changeLayout)
    return () => viewport.removeEventListener?.('change', changeLayout)
  }, [drawerQuery])
  const effectsEditor = useEffectsEditor(tool, (next) => { setAction(next === 'effect' ? next : null); setHoldStart(null); setRegion(null); setSelectedIds(new Set()) })
  const [shakeDraft, setShakeDraft] = useState<TrackShake | null>(null)
  const [selectedShake, setSelectedShake] = useState<string | null>(null)
  const lastShake = useRef<Pick<TrackShake, 'preset' | 'strength'>>({ preset: 'kick', strength: 50 })
  useEffect(() => { setShakeDraft(null); setSelectedShake(null) }, [activeChartId, trackId])
  const [holdStart, setHoldStart] = useState<{ lane: number; time: number } | null>(null)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const selectNotes = useCallback((ids: Set<string>) => {
    commitFocusedNoteProperty()
    setSelectedShake(null)
    setSelectedIds(ids)
  }, [])
  const [region, setRegion] = useState<{ start: number; end: number | null } | null>(null)
  const [clipboard, setClipboard] = useState(readChartClipboard)
  const [actionFeedback, setActionFeedback] = useState<{ id: number; tone: 'action' | 'empty' | 'ready'; title: string; detail: string } | null>(null)
  const feedbackTimerRef = useRef(0)
  const feedbackIdRef = useRef(0)
  const [openSheet, setOpenSheet] = useState<'info' | 'tempo' | 'settings' | 'playtest' | null>(null)
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  const [laneWidthPreview, setLaneWidthPreview] = useState<number | null>(null)
  const laneWidth = laneWidthPreview ?? preferences.editorLaneWidthPx
  const commitLaneWidth = (editorLaneWidthPx: number) => {
    setPreferences(current => ({ ...current, editorLaneWidthPx }))
    setLaneWidthPreview(null)
  }
  const [tempoTime, setTempoTime] = useState<number | null>(null)
  const [tempoDraft, setTempoDraft] = useState('')
  const [bpmDraft, setBpmDraft] = useState(String(chart.bpm))
  const [offsetDraft, setOffsetDraft] = useState(String(chart.offset))
  const [backgroundVideoStartDraft, setBackgroundVideoStartDraft] = useState(String(chart.backgroundVideoStartTime))
  const [videoPreviewChartId, setVideoPreviewChartId] = useState<string | null>(null)
  const regionNotes = useMemo(() => !region || region.end === null ? [] : notesInRegion(chart.notes, region.start, region.end).filter((note) => Boolean(note.red) === redMode), [chart.notes, redMode, region])
  const regionEffects = useMemo(() => {
    if (selectedShake) return chart.effects.filter(event => event.type === 'trackShake' && event.id === selectedShake)
    if (tool !== 'region' || !region || region.end === null) return []
    const { start, end } = region
    return chart.effects.filter((effect) => effect.time >= start && (effect.endTime ?? effect.time) <= end)
  }, [chart.effects, region, tool, selectedShake])
  const selectedNotes = useMemo(() => chart.notes.filter((note) => selectedIds.has(note.id) && Boolean(note.red) === redMode), [chart.notes, redMode, selectedIds])
  const canCopy = selectedNotes.length > 0 || regionEffects.length > 0
  const selectionKey = useMemo(() => JSON.stringify([...selectedIds]), [selectedIds])
  const regionStatus = useMemo(() => {
    if (effectsEditor.status) return effectsEditor.status
    if (actionFeedback) return actionFeedback
    if (tool === 'shake') return { tone: 'action', title: text(...shakeCopy.title), detail: text(...shakeCopy.hint) }
    if (tool === 'tempo') return { tone: 'action', title: text('选择 BPM 变化位置', 'Choose a BPM change position'), detail: text('点击节拍线，或按 Enter 选取判定线。', 'Click a beat line or press Enter here.') }
    if (tool !== 'region') return null
    if (!region) return { tone: 'action', title: text('选择区域起点', 'Choose the region start'), detail: text('点击节拍线，或按 Enter 标记起点。', 'Click a beat line or press Enter.') }
    if (region.end === null) return { tone: 'action', title: text('继续选择区域终点', 'Choose the region end'), detail: text(`起点 ${formatTime(region.start)}，点击另一条线或按 Enter。`, `Start ${formatTime(region.start)}; click a line or press Enter.`) }
    if (regionEffects.length) return { tone: 'ready', title: text(`已选择 ${regionNotes.length} 个音符、${regionEffects.length} 个特效`, `${regionNotes.length} notes and ${regionEffects.length} effects selected`), detail: text('可一起复制选区中的音符和特效。', 'Copy the notes and effects in this region together.') }
    if (!regionNotes.length) return { tone: 'empty', title: text('所选区域没有音符或特效', 'No notes or effects in this region'), detail: text('请选择包含音符或特效的范围。', 'Select a range containing notes or effects.') }
    return { tone: 'ready', title: text(`已选择 ${regionNotes.length} 个音符`, `${regionNotes.length} notes selected`), detail: text('现在可以复制或镜像这些音符。', 'You can now copy or mirror these notes.') }
  }, [effectsEditor.status, actionFeedback, region, regionEffects.length, regionNotes.length, text, tool])

  useEffect(() => setBpmDraft(String(chart.bpm)), [chart.bpm])
  useEffect(() => setOffsetDraft(String(chart.offset)), [chart.offset])
  useEffect(() => setBackgroundVideoStartDraft(String(chart.backgroundVideoStartTime)), [chart.backgroundVideoStartTime])
  useEffect(() => () => window.clearTimeout(feedbackTimerRef.current), [])

  const showEditorFeedback = useCallback((title: string, detail: string, tone: 'action' | 'empty' | 'ready' = 'ready') => {
    window.clearTimeout(feedbackTimerRef.current)
    setActionFeedback({ id: feedbackIdRef.current += 1, tone, title, detail })
    feedbackTimerRef.current = window.setTimeout(() => setActionFeedback(null), 5000)
  }, [])

  const applyBpm = (value: number) => {
    if (!Number.isFinite(value) || value < BPM_MIN || value > BPM_MAX) return
    commitEdit((previous) => retimeInitialBpm(previous, value))
  }
  const applyOffset = (value: number) => {
    if (!Number.isFinite(value)) return
    try { commitEdit((previous) => shiftChartOffset(previous, value)) }
    catch { showToast(text('偏移不能将事件移到谱面起点之前', 'Offset cannot move events before the chart start')); setOffsetDraft(String(chart.offset)) }
  }

  const resetToolContext = useCallback((next: ToolMode) => {
    if (next === 'note' || next === 'hold') {
      setNoteKind(next)
      setAction(null)
    } else setAction(next)
    setActionFeedback(null)
    setSelectedShake(null)
    setHoldStart(null)
    setRegion(null)
    setSelectedIds(new Set())
  }, [])
  const toggleRedMode = useCallback(() => {
    setRedMode((value) => !value)
    resetToolContext(noteKind)
  }, [noteKind, resetToolContext])
  const chooseRegionLine = useCallback((time: number) => {
    if (!region || region.end !== null) { setRegion({ start: time, end: null }); selectNotes(new Set()); return }
    const start = Math.min(region.start, time); const end = Math.max(region.start, time)
    setRegion({ start, end }); selectNotes(new Set(notesInRegion(chart.notes, start, end).filter((note) => Boolean(note.red) === redMode).map((note) => note.id)))
  }, [chart.notes, redMode, region, selectNotes])
  const openShake = (time: number) => {
    const existing = chart.effects.find((event): event is TrackShake => event.type === 'trackShake' && Math.abs(event.time - time) < 0.01)
    resetToolContext(noteKind)
    setShakeDraft(existing ?? { id: crypto.randomUUID(), time, type: 'trackShake', ...lastShake.current })
  }
  const saveShake = (event: TrackShake, copy: boolean) => {
    const original = chart.effects.find(item => item.id === event.id)
    if (event !== original) {
      const candidates = [...chart.effects.filter(item => item.id !== event.id), event]
      const effects = normalizeEffects(candidates)
      if (effects.length !== candidates.length) { showToast(text('该拍已有震动', 'A shake already exists here')); return }
      commitEdit(current => ({ ...current, effects }))
    }
    lastShake.current = { preset: event.preset, strength: event.strength }
    setShakeDraft(null)
    setSelectedShake(event.id)
    if (copy) {
      setClipboard(copyChartSelection(activeChartId, chart, [], [event], undefined, subdivision))
      playCopyConfirmation()
      showEditorFeedback(text('震动已复制', 'Shake copied'), text('移动到目标节拍线后粘贴。', 'Paste at the target beat line.'))
    }
  }
  const copySelection = useCallback(() => {
    if (!canCopy) return
    const regionStart = region?.end != null ? region.start : undefined
    setClipboard(copyChartSelection(activeChartId, chart, selectedNotes, regionEffects, regionStart, subdivision))
    setSelectedIds(new Set()); setSelectedShake(null); setRegion(null); setAction(null)
    playCopyConfirmation()
    showEditorFeedback(text('已复制到粘贴板', 'Copied to clipboard'), regionEffects.length
      ? text(`已复制 ${selectedNotes.length} 个音符、${regionEffects.length} 个特效。`, `Copied ${selectedNotes.length} notes and ${regionEffects.length} effects.`)
      : text(`已复制 ${selectedNotes.length} 个音符。`, `Copied ${selectedNotes.length} notes.`))
  }, [activeChartId, canCopy, chart, region, regionEffects, selectedNotes, showEditorFeedback, subdivision, text])
  const pasteClipboard = useCallback((time: number) => {
    if (!clipboard) return
    const mapped = mapChartSelection(clipboard, activeChartId, chart, time, subdivision)
    if (!mapped) {
      showEditorFeedback(text('无法粘贴到这里', 'Cannot paste here'), text('目标位置超出谱面时长，请选择另一条节拍线。', 'The target is outside the chart duration. Choose another beat line.'), 'empty'); return
    }
    const { notes: pasted, effects: pastedEffects } = mapped
    if (pastedEffects.length) {
      const candidates = [...chart.effects, ...pastedEffects]
      const effects = normalizeEffects(candidates)
      if (effects.length !== candidates.length) {
        showEditorFeedback(text('无法粘贴到这里', 'Cannot paste here'), text('同类特效位置重复，或变速与渐变区间重叠。', 'Duplicate effect of the same type or overlapping speed transition.'), 'empty'); return
      }
      commitEdit((previous) => ({ ...previous, effects, notes: pasted.length ? [...previous.notes, ...pasted].sort((a, b) => a.time - b.time) : previous.notes }))
    } else commitNotes([...chart.notes, ...pasted])
    if (pasted.length) setRedMode(Boolean(pasted[0].red))
    setSelectedShake(!pasted.length && pastedEffects.length === 1 && pastedEffects[0].type === 'trackShake' ? pastedEffects[0].id : null)
    setSelectedIds(new Set(pasted.map((note) => note.id))); setRegion(null); setAction(null)
    if (pastedEffects.length) showEditorFeedback(text('已粘贴选区内容', 'Region contents pasted'), text(`已粘贴 ${pasted.length} 个音符、${pastedEffects.length} 个特效。`, `Pasted ${pasted.length} notes and ${pastedEffects.length} effects.`))
    else showEditorFeedback(text('已粘贴音符', 'Notes pasted'), text(`${pasted.length} 个音符已粘贴并保持选中。`, `${pasted.length} notes pasted and kept selected.`))
  }, [activeChartId, chart, clipboard, commitEdit, commitNotes, showEditorFeedback, subdivision, text])
  const pasteAtCurrentBeat = useCallback(() => {
    pasteClipboard(snapToBeatLine(chart, editorRef.current?.flushSeek() ?? currentTime, subdivision))
  }, [chart, currentTime, pasteClipboard, subdivision])
  const mirrorSelection = useCallback(() => {
    if (!selectedNotes.length) return
    const ids = new Set(selectedNotes.map((note) => note.id))
    commitNotes(chart.notes.map((note) => ids.has(note.id) ? { ...note, lane: 3 - note.lane } : note)); showEditorFeedback(text('已镜像音符', 'Notes mirrored'), text(`${ids.size} 个音符已左右镜像。`, `${ids.size} notes mirrored horizontally.`))
  }, [chart.notes, commitNotes, selectedNotes, showEditorFeedback, text])
  const moveSelection = (code: string) => {
    if (!selectedNotes.length) return
    const laneDelta = code === 'ArrowRight' ? 1 : code === 'ArrowLeft' ? -1 : 0
    const first = selectedNotes.reduce((time, note) => Math.min(time, note.time), Infinity)
    const delta = laneDelta ? 0 : adjacentBeatLine(chart, first, subdivision, code === 'ArrowUp' ? 1 : -1) - first
    if ((!delta && !laneDelta) || selectedNotes.some(note =>
      note.lane + laneDelta < 0 || note.lane + laneDelta > 3 || (note.endTime ?? note.time) + delta > chart.duration
    )) return
    if (region?.end != null) {
      if (region.start + delta < 0 || region.end + delta > chart.duration) return
      setRegion({ start: region.start + delta, end: region.end + delta })
    }
    commitNotes(chart.notes.map(note => selectedIds.has(note.id) && Boolean(note.red) === redMode ? {
      ...note, lane: note.lane + laneDelta, time: note.time + delta,
      ...(note.endTime === undefined ? {} : { endTime: note.endTime + delta }),
    } : note))
  }
  const deleteSelection = useCallback(() => {
    if (selectedShake) {
      effectsEditor.remove(selectedShake)
      setSelectedShake(null)
      return
    }
    if (!selectedNotes.length) return
    commitNotes(chart.notes.filter((note) => !(selectedIds.has(note.id) && Boolean(note.red) === redMode)))
    resetToolContext(noteKind)
  }, [chart.notes, commitNotes, noteKind, redMode, resetToolContext, selectedIds, selectedNotes.length, selectedShake, effectsEditor])
  const toggleActionTool = useCallback((next: 'region' | 'delete') => {
    resetToolContext(tool === next ? noteKind : next)
  }, [noteKind, resetToolContext, tool])
  const chooseTempoLine = useCallback((time: number) => {
    const existing = chart.bpmChanges.find((change) => Math.abs(change.time - time) < 0.01)
    setTempoTime(time)
    setTempoDraft(String(existing?.bpm ?? bpmAtTime(chart, time)))
  }, [chart])
  const saveTempoChange = useCallback(() => {
    if (tempoTime === null) return
    const bpm = Number(tempoDraft)
    if (!Number.isFinite(bpm) || bpm < BPM_MIN || bpm > BPM_MAX) { showToast(text(`BPM 需在 ${BPM_MIN}–${BPM_MAX} 之间`, `BPM must be between ${BPM_MIN} and ${BPM_MAX}`)); return }
    commitEdit((previous) => ({
      ...previous,
      bpmChanges: [...previous.bpmChanges.filter((change) => Math.abs(change.time - tempoTime) >= 0.01), { time: tempoTime, bpm }].sort((a, b) => a.time - b.time),
    }))
    setTempoTime(null); setAction(null); showToast(text(`已在 ${formatTime(tempoTime)} 设置 ${bpm} BPM`, `Set ${bpm} BPM at ${formatTime(tempoTime)}`))
  }, [commitEdit, showToast, tempoDraft, tempoTime, text])
  const deleteTempoChange = useCallback((time: number) => {
    commitEdit((previous) => ({ ...previous, bpmChanges: previous.bpmChanges.filter((change) => Math.abs(change.time - time) >= 0.01) }))
    setTempoTime(null); showToast(text('已删除 BPM 变化点', 'BPM change removed'))
  }, [commitEdit, showToast, text])
  const startPlaytest = useCallback(async (fromStart: boolean, improvise = false) => {
    const pendingTime = editorRef.current?.flushSeek()
    if (isPlaying) await togglePlay(playbackRate, subdivision)
    setCurrentTime(fromStart ? 0 : pendingTime ?? currentTime)
    setImprovising(improvise)
    setPlaytestSubdivision(subdivision)
    setOpenSheet(null)
    navigate('playtest')
  }, [currentTime, isPlaying, playbackRate, setCurrentTime, setImprovising, setPlaytestSubdivision, subdivision, togglePlay])

  const rateIndex = PLAYBACK_RATES.findIndex(rate => rate === playbackRate)
  const changeRate = (rate: number) => {
    editorRef.current?.flushSeek()
    setPlaybackRate(rate)
  }
  const changeZoom = (editorZoom: number) => setChart(current => ({ ...current, settings: { ...current.settings, editorZoom } }))
  const keydown = useEffectEvent((event: KeyboardEvent) => {
    const target = event.target instanceof HTMLElement ? event.target : document.body
    if (!activeChartId || event.defaultPrevented || event.isComposing || event.altKey ||
      openSheet || propertiesOpen || shortcutsOpen || noteImportOpen || tempoTime !== null || effectsEditor.open ||
      target.isContentEditable || target.closest('input, select, textarea, .note-properties, [role="slider"], [role="combobox"]') ||
      document.querySelector('[role="dialog"], [role="alertdialog"], [role="listbox"], [role="menu"]')) return

    if (event.ctrlKey || event.metaKey) {
      const key = event.key.toLowerCase()
      if (event.shiftKey && key !== 'z') return
      switch (key) {
        case 's': void flushActiveChart().then(saved => { if (saved) showToast(text('已保存到内部谱面库', 'Saved to the local chart library')) }); break
        case 'z': event.shiftKey ? redo() : undo(); break
        case 'y': redo(); break
        case 'a':
          setRegion(null)
          setHoldStart(null)
          selectNotes(new Set(chart.notes.filter(note => Boolean(note.red) === redMode).map(note => note.id)))
          break
        case 'c': if (!canCopy) return; copySelection(); break
        case 'v': if (!clipboard || event.repeat) return; pasteAtCurrentBeat(); break
        default: return
      }
      event.preventDefault()
      return
    }

    const code = event.code
    if (event.shiftKey && code.startsWith('Arrow')) {
      if (selectedNotes.length) { event.preventDefault(); moveSelection(code) }
      return
    }
    const position = () => editorRef.current?.flushSeek() ?? currentTime
    const beat = () => snapToBeatLine(chart, position(), subdivision)
    if (event.shiftKey && code === 'KeyX' && !effectsEditor.picking) {
      event.preventDefault()
      if (!event.repeat) effectsEditor.setSpeedAt(beat())
      return
    }
    if (event.shiftKey && code !== 'Equal') return
    if (code === 'Space' && target.closest('.video-preview button')) return
    if (code === 'Space' || code === 'KeyQ') {
      event.preventDefault()
      if (!event.repeat) void toggleEditorPlay()
      return
    }
    if (['ArrowUp', 'ArrowDown', 'ArrowRight', 'ArrowLeft'].includes(code)) {
      const direction = code === 'ArrowDown' || code === 'ArrowLeft' ? -1 : 1
      setCurrentTime(adjacentBeatLine(chart, position(), code === 'ArrowUp' || code === 'ArrowDown' ? subdivision : 1, direction))
    } else if (event.repeat) return
    else if (code === 'Enter' && (tool === 'region' || tool === 'tempo' || tool === 'effect' || tool === 'shake')) {
      if (tool === 'region') chooseRegionLine(beat())
      else if (tool === 'tempo') chooseTempoLine(beat())
      else if (tool === 'shake') openShake(beat())
      else effectsEditor.onLine(beat())
    } else if (code === 'BracketLeft' || code === 'BracketRight') setSubdivision(current => stepSubdivision(current, code === 'BracketLeft' ? -1 : 1))
    else if (code === 'Minus' || code === 'Equal') changeZoom(clamp(Math.round(chart.settings.editorZoom * (code === 'Equal' ? 1.12 : 1 / 1.12)), 90, 1320))
    else {
      if (effectsEditor.picking) return
      switch (code) {
        case 'Digit1': case 'Numpad1': resetToolContext('note'); break
        case 'Digit2': case 'Numpad2': resetToolContext('hold'); break
        case 'KeyR': toggleRedMode(); break
        case 'KeyA': toggleActionTool('region'); break
        case 'KeyE': toggleActionTool('delete'); break
        case 'KeyM': mirrorSelection(); break
        case 'KeyP': setOpenSheet('playtest'); break
        case 'KeyB': chooseTempoLine(beat()); break
        case 'KeyX': effectsEditor.setOpen(true); break
        case 'KeyT': setOpenSheet('tempo'); break
        case 'KeyS': setOpenSheet('settings'); break
        case 'F1': setShortcutsOpen(true); break
        case 'Escape': resetToolContext(noteKind); break
        case 'Delete': deleteSelection(); break
        case 'Comma': case 'Period':
          changeRate(PLAYBACK_RATES[clamp(rateIndex + (code === 'Comma' ? -1 : 1), 0, PLAYBACK_RATES.length - 1)])
          break
        default: {
          const lane = editorLaneKeys.findIndex(key => code === 'Key' + key)
          if (lane === -1) return
          editorRef.current?.pressLane(lane)
        }
      }
    }
    event.preventDefault()
  })
  useEffect(() => {
    window.addEventListener('keydown', keydown)
    return () => window.removeEventListener('keydown', keydown)
  }, [])

  if (!activeChartId) return <div className="editor-page page-enter">
    {window.sylunae && <header className="editor-toolbar" />}
    <div className="editor-workspace">
      <div className="library-empty"><BookOpen /><h1>{text('未选择谱面', 'No chart selected')}</h1><GameButton className="primary" onClick={() => navigate('manage')}>{text('前往我的谱面', 'Go to My Charts')}</GameButton></div>
    </div>
  </div>

  const propertiesDescription = selectedNotes.length
    ? text(`已选 ${selectedNotes.length} 个音符`, `${selectedNotes.length} selected`)
    : text(...notePropertiesCopy.emptySelection)
  const selectedNote = selectedNotes.length === 1 ? selectedNotes[0] : null
  const notePosition = selectedNote && <p className="note-properties-position" title={text(...notePropertiesCopy.id) + ' ' + selectedNote.id}>
    {editorLaneKeys[selectedNote.lane]} · {formatTime(selectedNote.time)}{selectedNote.endTime != null && ' – ' + formatTime(selectedNote.endTime)}
  </p>
  const propertiesPanel = !!selectedNotes.length && <Suspense fallback={null}>
    <NotePropertiesPanel key={selectionKey} notes={selectedNotes} />
  </Suspense>

  const onPropertiesKeyDown = (event: ReactKeyboardEvent<HTMLElement>) => {
    const target = event.target
    if (event.defaultPrevented || !(event.ctrlKey || event.metaKey) || event.altKey || !(target instanceof Element)
      || !event.currentTarget.contains(target) || target.hasAttribute('data-draft')) return
    const key = event.key.toLowerCase()
    if (key !== 'z' && key !== 'y') return
    event.preventDefault()
    if (key === 'y' || event.shiftKey) redo()
    else undo()
  }

  return <Sheet open={propertiesOpen} onOpenChange={open => {
    if (!open) commitFocusedNoteProperty()
    setPropertiesTarget(open ? { chartId: activeChartId, trackId } : null)
  }}><div className="editor-page page-enter">
    <header className="editor-toolbar" aria-label={text('编辑器工具栏', 'Editor toolbar')}>
      <EditorButton label={text('退出编辑器', 'Exit editor')} onClick={leaveEditor}><ArrowLeft /></EditorButton>
      <GameButton className="primary editor-transport" aria-keyshortcuts="Space Q" aria-label={isPlaying ? text('暂停', 'Pause') : text('播放', 'Play')} onClick={() => void toggleEditorPlay()}>
        {isPlaying ? <Pause /> : <Play />}<span>{isPlaying ? text('暂停', 'Pause') : text('播放', 'Play')}</span><kbd aria-hidden>Space</kbd>
      </GameButton>
      <time>{formatTime(currentTime)}</time>
      <div className="playback-rate">{PLAYBACK_RATES.map(rate =>
        <GameButton key={rate} size="sm" aria-pressed={playbackRate === rate} onClick={() => changeRate(rate)}>{rate}×</GameButton>)}</div>
      <GameButton className="compact-rate" aria-label={text('切换播放速度', 'Cycle playback rate')} onClick={() => changeRate(PLAYBACK_RATES[(rateIndex + 1) % PLAYBACK_RATES.length])}>{playbackRate}×</GameButton>
      <div className="editor-drag-space" />
      <div className="editor-utility-actions">
        <EditorButton shortcut="T" onClick={() => setOpenSheet('tempo')} label={text('BPM 变化', 'BPM changes')}><Gauge /><span>BPM</span></EditorButton>
        <EditorButton shortcut="S" onClick={() => setOpenSheet('settings')} label={text('谱面设置', 'Chart settings')}><SlidersHorizontal /><span>{text('设置', 'Settings')}</span></EditorButton>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <GameButton aria-label={text('更多', 'More')}><Ellipsis /><span>{text('更多', 'More')}</span></GameButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => setOpenSheet('info')}><BookOpen />{text('谱面信息', 'Chart info')}</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => { editorRef.current?.flushSeek(); setNoteImportOpen(true) }}><FileUp />{text(noteImportTitle.zh, noteImportTitle.en)}</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setShortcutsOpen(true)}><Keyboard />{text(...editorShortcutCopy.title)}<DropdownMenuShortcut>F1</DropdownMenuShortcut></DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <GameButton className="primary editor-playtest" aria-label={text('谱面试玩', 'Playtest')} aria-keyshortcuts="P" onClick={() => setOpenSheet('playtest')}>
        <Gamepad2 /><span>{text('谱面试玩', 'Playtest')}</span><kbd aria-hidden>P</kbd>
      </GameButton>
    </header>
    <Dialog open={shortcutsOpen} onOpenChange={setShortcutsOpen}>
      <DialogContent className="editor-shortcut-dialog">
        <DialogHeader><DialogTitle>{text(...editorShortcutCopy.title)}</DialogTitle>
          <DialogDescription>{text(...editorShortcutCopy.instructions)}</DialogDescription>
        </DialogHeader>
        <EditorShortcuts />
      </DialogContent>
    </Dialog>
    <div className="editor-workspace">
      <div className="editor-stage-layout">
        <div className="editor-canvas" style={{ '--track-width': laneWidth + 'px' } as React.CSSProperties}>
          <ChartEditor
            ref={editorRef}
            laneWidthPx={laneWidthPreview ?? undefined}
            chart={chart} currentTime={currentTime} subdivision={subdivision} tool={tool} redMode={redMode} holdStart={holdStart}
            selectedIds={selectedIds} region={region} isPlaying={isPlaying} onSeek={setCurrentTime}
            onNotesChange={commitNotes} onHoldStart={setHoldStart} onSelectionChange={selectNotes}
            onRegionLine={chooseRegionLine} onTempoLine={chooseTempoLine} onEffectLine={effectsEditor.onLine} onShakeLine={openShake} selectedShake={selectedShake}
            onEffectEdit={event => {
              if (effectsEditor.picking) effectsEditor.onLine(event.time)
              else if (event.type === 'trackShake') openShake(event.time)
              else effectsEditor.edit(event)
            }} onEffectDraw={effectsEditor.draw}
            onRegionMove={(delta) => setRegion((current) => current && current.end !== null ? { start: current.start + delta, end: current.end + delta } : current)}
            onZoomChange={changeZoom}
          />
        </div>
        <div className="editor-tool-column">
          <aside className={`editor-action-rail${redMode ? ' red-placement' : ''}`} data-scroll-region aria-label={text('音符工具', 'Note tools')}>
            <SnapControl value={subdivision} onChange={setSubdivision} />
            <GameButton className="editor-action" aria-keyshortcuts="1" aria-pressed={tool === 'note'} onClick={() => resetToolContext('note')}><span className="note-glyph tap" /><b>NOTE</b><kbd aria-hidden>1</kbd></GameButton>
            <GameButton className="editor-action" aria-keyshortcuts="2" aria-pressed={tool === 'hold'} onClick={() => resetToolContext('hold')}><span className="note-glyph hold" /><b>HOLD</b><kbd aria-hidden>2</kbd></GameButton>
            <GameButton className="editor-action red-mode-toggle" aria-label={text(redZoneCopy.mode.zh, redZoneCopy.mode.en)} aria-pressed={redMode} aria-keyshortcuts="R" onClick={toggleRedMode}><Diamond /><b>{text(redZoneCopy.mode.zh, redZoneCopy.mode.en)}</b><kbd aria-hidden>R</kbd></GameButton>
            <GameButton className="editor-action effect-tool" aria-keyshortcuts="X" aria-haspopup="dialog"
              disabled={!!effectsEditor.picking} aria-expanded={effectsEditor.open}
              title={text('特效面板 (X) · 当前格变速 (Shift+X)', 'Effects (X) · Speed at cursor (Shift+X)')} onClick={() => effectsEditor.setOpen(true)}>
              <Sparkles /><b>{text(editorEffects.title.zh, editorEffects.title.en)}</b><kbd aria-hidden>X</kbd>
            </GameButton>
            <GameButton className="editor-action" aria-pressed={tool === 'region'} aria-keyshortcuts="A" onClick={() => toggleActionTool('region')}><ScanSearch /><b>{text('区域', 'Region')}</b><kbd aria-hidden>A</kbd></GameButton>
            <GameButton className="editor-action danger" aria-pressed={tool === 'delete'} aria-keyshortcuts="E" onClick={() => toggleActionTool('delete')}><Trash2 /><b>{text('删除', 'Delete')}</b><kbd aria-hidden>E</kbd></GameButton>
            <div className="editor-compact-actions">
              <EditorButton shortcut="Control+C" disabled={!canCopy} onClick={copySelection} label={text('复制选中内容', 'Copy selection')}><Copy /></EditorButton>
              <EditorButton shortcut="Control+V" disabled={!clipboard} onClick={pasteAtCurrentBeat} label={text('粘贴到当前判定线', 'Paste at the current judgment line')}><ClipboardPaste /></EditorButton>
              <EditorButton shortcut="M" disabled={!selectedNotes.length} onClick={mirrorSelection} label={text('镜像选中音符', 'Mirror selected notes')}><FlipHorizontal2 /></EditorButton>
            </div>
            <div className="editor-compact-actions">
              <EditorButton shortcut="Control+Z" disabled={!historyLength} onClick={undo} label={text('撤回', 'Undo')}><Undo2 /></EditorButton>
              <EditorButton shortcut="Control+Y" disabled={!futureLength} onClick={redo} label={text('重做', 'Redo')}><Redo2 /></EditorButton>
            </div>
            <TrackWidthMenu value={laneWidth} onChange={commitLaneWidth} />
            {propertiesInDrawer && <SheetTrigger asChild><GameButton className="editor-action" disabled={!selectedNotes.length}>
              <SlidersHorizontal /><b>{text(...notePropertiesCopy.title)}</b>
            </GameButton></SheetTrigger>}
          </aside>
          {regionStatus && <div key={actionFeedback?.id} className="region-workflow-status" role="status" data-tone={regionStatus.tone} data-feedback={Boolean(actionFeedback)}><span><ScanSearch /></span><div><strong>{regionStatus.title}</strong><small>{regionStatus.detail}</small></div></div>}
        </div>
        {videoPreviewChartId === activeChartId && chart.backgroundType === 'video' && backgroundUrl && (
          <BackgroundVideoPreview
            key={backgroundUrl} src={backgroundUrl} audioRef={audioRef} editorOutput={editorOutput} hasAudio={Boolean(audioUrl)}
            currentTime={currentTime} duration={chart.duration} startTime={chart.backgroundVideoStartTime} isPlaying={isPlaying}
            onTogglePlay={() => void toggleEditorPlay()}
            onSeek={(time) => { editorRef.current?.flushSeek(); setCurrentTime(time) }}
            onClose={() => setVideoPreviewChartId(null)}
          />
        )}
      </div>
      {!propertiesInDrawer && <aside className="note-properties note-inspector" aria-labelledby="note-inspector-title" tabIndex={-1} onKeyDown={onPropertiesKeyDown}>
        <header className="note-properties-header">
          <div className="note-properties-header-summary">
            <h2 id="note-inspector-title">{text(...notePropertiesCopy.inspector)}</h2>
            <p className="note-properties-description">{propertiesDescription}</p>
            {notePosition}
          </div>
        </header>
        {propertiesPanel || <EditorShortcuts compact />}
      </aside>}
    </div>

    {propertiesInDrawer && <SheetContent side="bottom" showCloseButton={false} overlayClassName="note-properties-overlay"
      className="note-properties note-properties-drawer data-[side=bottom]:data-open:slide-in-from-bottom-full data-[side=bottom]:data-closed:slide-out-to-bottom-full"
      onKeyDown={onPropertiesKeyDown}
      onEscapeKeyDown={event => {
        if (event.target instanceof HTMLInputElement && event.target.hasAttribute('data-draft')) event.preventDefault()
      }}>
      <SheetHeader className="note-properties-header">
        <div className="note-properties-header-summary">
          <SheetTitle>{text(...notePropertiesCopy.title)}</SheetTitle>
          <SheetDescription className="note-properties-description">{propertiesDescription}</SheetDescription>
          {notePosition}
        </div>
        <div className="note-properties-header-actions">
          <Button variant="ghost" size="icon-sm" disabled={!historyLength} onClick={undo} aria-label={text('撤回', 'Undo')} title={text('撤回', 'Undo')}><Undo2 /></Button>
          <Button variant="ghost" size="icon-sm" disabled={!futureLength} onClick={redo} aria-label={text('重做', 'Redo')} title={text('重做', 'Redo')}><Redo2 /></Button>
          <SheetClose asChild><Button variant="ghost" size="icon-sm" aria-label={text(...notePropertiesCopy.close)}><X /></Button></SheetClose>
        </div>
      </SheetHeader>
      {propertiesPanel}
    </SheetContent>}

    <EffectsModule editor={effectsEditor} subdivision={subdivision} addShake={() => resetToolContext('shake')}
      onShake={event => { setCurrentTime(event.time); openShake(event.time) }} />
    {shakeDraft && <ShakeDialog initial={shakeDraft} beat={formatBeat(chart, shakeDraft.time)}
      existing={chart.effects.some(event => event.id === shakeDraft.id)}
      onClose={() => setShakeDraft(null)} onSave={saveShake}
      onDelete={() => { effectsEditor.remove(shakeDraft.id); setShakeDraft(null) }} />}
    {noteImportOpen && <Suspense fallback={null}><NoteImportDialog key={`${activeChartId}:${trackId}`} onClose={() => setNoteImportOpen(false)} onApplied={() => { setSelectedIds(new Set()); setHoldStart(null); setRegion(null); setAction(null) }} /></Suspense>}

    <Sheet open={openSheet === 'info'} onOpenChange={(open) => setOpenSheet(open ? 'info' : null)}>
      <SheetContent className="editor-sheet">
        <SheetHeader><SheetTitle>{text('谱面信息', 'Chart info')}</SheetTitle><SheetDescription>{storageStatus === 'saving' ? text('正在保存到内部谱面库', 'Saving to the local chart library') : storageStatus === 'error' ? text('内部保存失败', 'Local save failed') : text('已自动保存到内部谱面库', 'Autosaved to the local chart library')}</SheetDescription></SheetHeader>
        <div className="editor-sheet-scroll" data-scroll-region>
          <section className="sheet-section config-form">
            <ChartTrackFields key={`${activeChartId}:${trackId}`} track={chart} onCommit={(field, value) => {
              setChart(current => current[field] === value ? current : { ...current, [field]: value })
            }} />
          </section>
          <section className="sheet-section">
            <div className="sheet-section-heading"><span><Music2 /></span><div><h3>{text('歌曲信息', 'Song info')}</h3><p>{text('修改初始 BPM 时会保持音符相对节拍位置。', 'Changing the initial BPM preserves each note’s relative beat position.')}</p></div></div>
            <div className="config-form">
              <label><span>{text('歌曲标题', 'Song title')}</span><Input value={chart.title} onChange={(event) => setChart((current) => ({ ...current, title: event.target.value }))} /></label>
              <label><span>{text('艺术家', 'Artist')}</span><Input value={chart.artist} placeholder="Unknown artist" onChange={(event) => setChart((current) => ({ ...current, artist: event.target.value }))} /></label>
              <label><span>{text('初始 BPM', 'Initial BPM')}</span><Input inputMode="decimal" value={bpmDraft} onChange={(event) => { const raw = event.target.value; setBpmDraft(raw) }} onBlur={() => { const value = Number(bpmDraft); if (bpmDraft === '' || !Number.isFinite(value) || value < BPM_MIN || value > BPM_MAX) { showToast(text(`BPM 需在 ${BPM_MIN}–${BPM_MAX} 之间`, `BPM must be between ${BPM_MIN} and ${BPM_MAX}`)); setBpmDraft(String(chart.bpm)) } else applyBpm(value) }} /></label>
              <label><span>{text('谱面偏移（ms）', 'Chart offset (ms)')}</span><Input inputMode="numeric" value={offsetDraft} onChange={(event) => { const raw = event.target.value; setOffsetDraft(raw) }} onBlur={() => { if (offsetDraft === '' || !Number.isFinite(Number(offsetDraft))) { showToast(text('偏移值必须是有效毫秒数', 'Offset must be a valid millisecond value')); setOffsetDraft(String(chart.offset)) } else applyOffset(Number(offsetDraft)) }} /></label>
            </div>
            <div className="chart-media-card">
              <button type="button" className="chart-media-picker" onClick={() => void chooseAudio()}>
                <span className="audio-icon"><Upload /></span>
                <span><strong>{chart.audioName || text('上传音频文件', 'Upload audio file')}</strong><small>{text('MP3、WAV、OGG、M4A 或 FLAC', 'MP3, WAV, OGG, M4A, or FLAC')}</small></span>
                <b>{chart.audioName ? text('替换', 'Replace') : text('上传', 'Upload')}</b>
              </button>
              {audioUrl && <Button type="button" variant="outline" size="sm" disabled={detectingBpm} onClick={detectCurrentBpm}>{text(bpmDetectionCopy.detect.zh, bpmDetectionCopy.detect.en)}</Button>}
            </div>
            {locateAudioFile && activeChartId && chart.audioPath && <AudioFileLocation key={`${activeChartId}:${chart.audioPath}`} chartId={activeChartId} locate={locateAudioFile} />}
            <div className="chart-media-card">
              <button type="button" className="chart-media-picker" onClick={() => void chooseBackground()}>
                <span className="audio-icon"><ImagePlus /></span>
                <span><strong>{chart.backgroundName || text('上传试玩背景', 'Upload playtest background')}</strong><small>{text('图片或 MP4 / WebM 视频', 'Image or MP4 / WebM video')}</small></span>
                <b>{chart.backgroundName ? text('替换', 'Replace') : text('上传', 'Upload')}</b>
              </button>
              {chart.backgroundName && <Button type="button" variant="outline" size="icon" title={text('移除背景', 'Remove background')} onClick={() => void removeBackground()}><X /></Button>}
            </div>
            {chart.backgroundType === 'video' && (
              <div className="video-preview-setting">
                <label className="video-start-setting"><span><strong>{text('视频起始偏移（ms）', 'Video start offset (ms)')}</strong><small>{text('正数延后开始，负数提前播放', 'Positive values delay playback; negative values start early')}</small></span><Input inputMode="numeric" value={backgroundVideoStartDraft} onChange={(event) => setBackgroundVideoStartDraft(event.target.value)} onBlur={() => { const value = Number(backgroundVideoStartDraft); if (!Number.isFinite(value)) { showToast(text('视频起始偏移必须是有效毫秒数', 'Video start offset must be a valid millisecond value')); setBackgroundVideoStartDraft(String(chart.backgroundVideoStartTime)); return } const backgroundVideoStartTime = Math.round(value); setBackgroundVideoStartDraft(String(backgroundVideoStartTime)); setChart((current) => ({ ...current, backgroundVideoStartTime })) }} /></label>
                <Button type="button" variant="outline" disabled={!backgroundUrl} onClick={() => {
                  editorRef.current?.flushSeek()
                  setVideoPreviewChartId(activeChartId)
                  setOpenSheet(null)
                }}><Play />{text(backgroundVideoPreviewCopy.title.zh, backgroundVideoPreviewCopy.title.en)}</Button>
              </div>
            )}
            <div className="chart-media-card">
              <button type="button" className="chart-media-picker" onClick={() => void chooseCover()}>
                <span className="audio-icon cover-preview">{coverUrl ? <img src={coverUrl} alt="" /> : <ImagePlus />}</span>
                <span><strong>{chart.coverName || text('上传曲目封面', 'Upload cover art')}</strong><small>{text('PNG、JPG、WebP 或 AVIF', 'PNG, JPG, WebP, or AVIF')}</small></span>
                <b>{chart.coverName ? text('替换', 'Replace') : text('上传', 'Upload')}</b>
              </button>
              {chart.coverName && <Button type="button" variant="outline" size="icon" title={text('移除封面', 'Remove cover')} onClick={() => void removeCover()}><X /></Button>}
            </div>
          </section>
        </div>
      </SheetContent>
    </Sheet>

    <Sheet open={openSheet === 'tempo'} onOpenChange={(open) => setOpenSheet(open ? 'tempo' : null)}>
      <SheetContent className="editor-sheet">
        <SheetHeader><SheetTitle>{text('BPM 变化', 'BPM changes')}</SheetTitle><SheetDescription>{text('在任意节拍线上设置从该位置开始生效的 BPM。', 'Set a BPM on any beat line that takes effect from that point.')}</SheetDescription></SheetHeader>
        <div className="editor-sheet-scroll" data-scroll-region>
          <section className="sheet-section">
            <div className="sheet-section-heading"><span><Gauge /></span><div><h3>{text('BPM 时间轴', 'Tempo timeline')}</h3><p>{chart.bpmChanges.length ? text(`已有 ${chart.bpmChanges.length} 个 BPM 变化点`, `${chart.bpmChanges.length} BPM changes`) : text('当前谱面使用固定 BPM', 'This chart uses a fixed BPM')}</p></div></div>
            <Button className="tempo-add-button" onClick={() => { setOpenSheet(null); resetToolContext('tempo') }}><Plus />{text('选择节拍线添加 BPM 变化', 'Choose a beat line to add a BPM change')}</Button>
            <div className="tempo-change-list" data-scroll-region>{chart.bpmChanges.length ? chart.bpmChanges.map((change) => <div key={change.time}><button onClick={() => { setCurrentTime(change.time); setOpenSheet(null); chooseTempoLine(change.time) }}><time>{formatTime(change.time)}</time><strong>{change.bpm} BPM</strong></button><Button variant="ghost" size="icon-sm" title={text('删除 BPM 变化点', 'Delete BPM change')} onClick={() => deleteTempoChange(change.time)}><Trash2 /></Button></div>) : <p>{text('点击上方按钮，再选择轨道中的目标节拍线。', 'Click the button above, then choose the target beat line in the lanes.')}</p>}</div>
          </section>
        </div>
      </SheetContent>
    </Sheet>

    <Sheet open={openSheet === 'settings'} onOpenChange={(open) => {
      if (!open) setLaneWidthPreview(null)
      setOpenSheet(open ? 'settings' : null)
    }}>
      <SheetContent className="editor-sheet">
        <SheetHeader><SheetTitle>{text('谱面设置', 'Chart settings')}</SheetTitle><SheetDescription>{text('调整当前编辑器的时间轴显示与操作偏好。', 'Adjust the current editor timeline and interaction preferences.')}</SheetDescription></SheetHeader>
        <div className="editor-sheet-scroll" data-scroll-region>
          <section className="sheet-section">
            <div className="sheet-section-heading"><span><SlidersHorizontal /></span><div><h3>{text('时间轴布局', 'Timeline layout')}</h3><p>{text('只影响编辑区域，不改变谱面内容与试玩画面。', 'Only affects the editor and does not change chart content or playtesting.')}</p></div></div>
            <label className="slider-setting"><span><strong>{text('判定线高度', 'Judgment line height')}</strong><small>{text('判定线距离编辑区域底部的位置', 'Distance of the judgment line from the bottom of the editor')}</small></span><div><Slider min={100} max={360} step={10} value={[preferences.judgmentLineHeight]} onValueChange={([judgmentLineHeight]) => setPreferences((current) => ({ ...current, judgmentLineHeight }))} /><output>{preferences.judgmentLineHeight}px</output></div></label>
            <label className="slider-setting"><span><strong>{text('时间轴缩放', 'Timeline zoom')}</strong><small>{text('也可以按住 Ctrl 并滚动轨道', 'You can also hold Ctrl and scroll over the lanes')}</small></span><div><Slider min={90} max={1320} step={10} value={[chart.settings.editorZoom]} onValueChange={([editorZoom]) => setChart((current) => ({ ...current, settings: { ...current.settings, editorZoom } }))} /><output>{Math.round(chart.settings.editorZoom / 2.3)}%</output></div></label>
            <div className="slider-setting">
              <span><strong>{text('轨道宽度', 'Lane width')}</strong><small>{text('所有谱面共用，窗口缩放时保持固定', 'Fixed across charts and window sizes')}</small></span>
              <div>
                <Slider
                  thumbLabel={text('轨道宽度', 'Lane width')}
                  min={EDITOR_LANE_WIDTH.min}
                  max={EDITOR_LANE_WIDTH.max}
                  step={EDITOR_LANE_WIDTH.step}
                  value={[laneWidth]}
                  onValueChange={([width]) => setLaneWidthPreview(width)}
                  onValueCommit={([width]) => commitLaneWidth(width)}
                />
                <output>{laneWidth} px</output>
              </div>
            </div>
          </section>
          <section className="sheet-section">
            <div className="sheet-section-heading"><span><Play /></span><div><h3>{text('当前状态', 'Current status')}</h3><p>{text(`${chart.notes.length} 个音符`, `${chart.notes.length} notes`)} · {formatTime(currentTime)} / {formatTime(chart.duration)}</p></div></div>
            {audioUrl && <Button type="button" variant="outline" size="sm" onClick={downloadEditorTrace}>{text(editorTraceCopy.zh, editorTraceCopy.en)}</Button>}
          </section>
        </div>
      </SheetContent>
    </Sheet>

    <Sheet open={openSheet === 'playtest'} onOpenChange={(open) => setOpenSheet(open ? 'playtest' : null)}>
      <SheetContent className="editor-sheet playtest-entry-sheet">
        <SheetHeader><SheetTitle>{text('谱面试玩', 'Playtest')}</SheetTitle><SheetDescription>{text('选择这次试玩的开始位置。', 'Choose where to begin this playtest.')}</SheetDescription></SheetHeader>
        <div className="playtest-entry-options editor-sheet-scroll" data-scroll-region>
          <PlaytestRate value={preferences.playtestPlaybackRate}
            onChange={rate => setPreferences(current => ({ ...current, playtestPlaybackRate: rate }))} />
          <button onClick={() => void startPlaytest(false, true)}><span><Sparkles /></span><div><strong>{text(improvisationCopy.title.zh, improvisationCopy.title.en)}</strong><small>{text(improvisationCopy.entry.zh, improvisationCopy.entry.en)}</small></div></button>
          <button onClick={() => void startPlaytest(false)}><span><Play /></span><div><strong>{text('从当前位置开始', 'Start at current position')}</strong><small>{formatTime(currentTime)} · {text('跳过此前音符', 'Skip earlier notes')}</small></div></button>
          <button onClick={() => void startPlaytest(true)}><span><Gamepad2 /></span><div><strong>{text('从头开始', 'Start from beginning')}</strong><small>00:00.000 · {text('完整试玩整份谱面', 'Play the full chart')}</small></div></button>
        </div>
      </SheetContent>
    </Sheet>

    <Dialog open={tempoTime !== null} onOpenChange={(open) => { if (!open) setTempoTime(null) }}>
      <DialogContent className="tempo-dialog">
        <DialogHeader><DialogTitle>{text('设置 BPM 变化', 'Set BPM change')}</DialogTitle><DialogDescription>{tempoTime === null ? '' : text(`从 ${formatTime(tempoTime)} 的节拍线开始使用新 BPM。`, `Use the new BPM from the beat line at ${formatTime(tempoTime)}.`)}</DialogDescription></DialogHeader>
        <label><span>BPM</span><Input autoFocus={!isTouchWeb()} inputMode="decimal" value={tempoDraft} onChange={(event) => setTempoDraft(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') saveTempoChange() }} /></label>
        <DialogFooter>{tempoTime !== null && chart.bpmChanges.some((change) => Math.abs(change.time - tempoTime) < 0.01) && <Button variant="destructive" onClick={() => deleteTempoChange(tempoTime)}>{text('删除 BPM 变化点', 'Delete BPM change')}</Button>}<Button variant="outline" onClick={() => setTempoTime(null)}>{text('取消', 'Cancel')}</Button><Button onClick={saveTempoChange}>{text('保存', 'Save')}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </div></Sheet>
}
