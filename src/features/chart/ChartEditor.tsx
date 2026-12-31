import { shakeAt, shakeTransform, trackShakes } from './effects/trackShake'
import { EffectMarkers } from './effects/EffectMarkers'
import { scrollSpeedMap, type ChartEffect } from './effects/scrollSpeed'
import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { ChartBar, Gauge, TriangleAlert } from 'lucide-react'
import { createEditorNoteIndex, findEditorNoteOverlaps, visibleEditorNotes } from './editorTimeline'
import { adjacentBeatLine, beatAtTime, beatLinesInRange, bpmAtTime, scrollPositionAtTime, snapToBeatLine, timeAtScrollPosition } from './tempoMap'
import { usePreferences } from '@/app/preferences'
import { useI18n } from '@/app/i18n'
import { GameButton } from '@/components/ui/game-controls'
import { editorEffects, editorLaneKeys, editorOverlapCopy, notePropertiesCopy } from '@/config/app'
import type { Chart, ChartNote, ToolMode } from './types'

const LANE_COLORS = ['var(--editor-note-blue)', 'var(--editor-note-purple)', 'var(--editor-note-purple)', 'var(--editor-note-blue)']
const TOUCH_DRAG_THRESHOLD = 8
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))
const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

export interface ChartEditorHandle {
  flushSeek(): number | null
  pressLane(lane: number): void
}

interface EditorProps {
  ref?: React.Ref<ChartEditorHandle>
  chart: Chart
  laneWidthPx?: number
  currentTime: number
  subdivision: number
  tool: ToolMode
  redMode?: boolean
  holdStart: { lane: number; time: number } | null
  selectedIds: Set<string>
  region: { start: number; end: number | null } | null
  isPlaying: boolean
  onSeek(time: number): void
  onNotesChange(notes: ChartNote[]): void
  onHoldStart(value: { lane: number; time: number } | null): void
  onSelectionChange(ids: Set<string>): void
  onRegionLine(time: number): void
  onRegionMove?(delta: number): void
  onTempoLine(time: number): void
  selectedShake?: string | null
  onShakeLine?(time: number): void
  onEffectDraw?(start: number, end: number): void
  onEffectLine(time: number): void
  onEffectEdit(effect: ChartEffect): void
  onZoomChange(value: number): void
}

const formatOverviewTime = (milliseconds: number) => {
  const seconds = Math.max(0, milliseconds) / 1000
  return `${Math.floor(seconds / 60).toString().padStart(2, '0')}:${Math.floor(seconds % 60).toString().padStart(2, '0')}`
}

export function ChartEditor({ ref, chart, laneWidthPx, currentTime, subdivision, tool, redMode = false, holdStart, selectedIds, region, isPlaying, onSeek, onNotesChange, onHoldStart, onSelectionChange, onRegionLine, onRegionMove, onTempoLine, onEffectLine, onEffectEdit, onEffectDraw, onShakeLine, selectedShake, onZoomChange }: EditorProps) {
  const { preferences } = usePreferences()
  const laneWidth = laneWidthPx ?? preferences.editorLaneWidthPx
  const { text } = useI18n()
  const laneRef = useRef<HTMLDivElement>(null)
  const [laneHeight, setLaneHeight] = useState(700)
  const [viewportTime, setViewportTime] = useState(currentTime)
  const [dragPreview, setDragPreview] = useState<Record<string, { lane: number; time: number; endTime?: number }>>({})
  const dragPreviewRef = useRef<Record<string, { lane: number; time: number; endTime?: number }>>({})
  const viewportTimeRef = useRef(currentTime)
  const currentTimeRef = useRef(currentTime)
  const notesRef = useRef(chart.notes)
  notesRef.current = chart.notes
  const previewingSeekRef = useRef(false)
  const seekCommitTimerRef = useRef(0)
  const seekFrameRef = useRef(0)
  const pendingViewportTimeRef = useRef(currentTime)
  const pointerCleanupRef = useRef<() => void>(() => undefined)
  const suppressRegionClickRef = useRef(false)
  const pps = chart.settings.editorZoom
  const minJudgmentY = Math.min(120, laneHeight * .6)
  const judgmentY = clamp(laneHeight - preferences.judgmentLineHeight, minJudgmentY, Math.max(minJudgmentY, laneHeight - 80))
  const timelineTime = previewingSeekRef.current ? viewportTime : currentTime
  const [previewSpeed, setPreviewSpeed] = useState(false)
  const [densityOpen, setDensityOpen] = useState(false)
  const densityLabel = text(editorEffects.density.zh, editorEffects.density.en)
  const speedMap = previewSpeed ? scrollSpeedMap(chart.effects) : null
  const positionAt = useCallback((time: number) => speedMap ? speedMap.positionAt(time) : scrollPositionAtTime(chart, time), [chart, speedMap])
  const timeAt = useCallback((position: number, anchor: number) => speedMap
    ? clamp(speedMap.timeAtPosition(position, anchor), 0, chart.duration)
    : timeAtScrollPosition(chart, position), [chart, speedMap])
  const timelinePosition = positionAt(timelineTime)
  currentTimeRef.current = currentTime
  if (!previewingSeekRef.current) {
    viewportTimeRef.current = currentTime
    pendingViewportTimeRef.current = currentTime
  }
  const noteIndex = useMemo(() => createEditorNoteIndex(chart.notes), [chart.notes])
  const overlaps = useMemo(() => findEditorNoteOverlaps(chart.notes), [chart.notes])
  const visibleRange = useMemo(() => ({
    from: timeAt(timelinePosition - (laneHeight - judgmentY + 160) / pps * 1000, 0),
    to: timeAt(timelinePosition + (judgmentY + 160) / pps * 1000, chart.duration),
  }), [chart.duration, judgmentY, laneHeight, pps, timelinePosition, timeAt])
  const visibleNotes = useMemo(
    () => visibleEditorNotes(noteIndex, visibleRange.from, visibleRange.to),
    [noteIndex, visibleRange],
  )
  const lines = useMemo(() => {
    const beats = beatLinesInRange(chart, visibleRange.from, visibleRange.to, subdivision)
    if (!speedMap) return beats
    // A stop collapses multiple beats onto a single row.
    return beats.filter((line, i) => !i || speedMap.positionAt(line.time) !== speedMap.positionAt(beats[i - 1].time))
  }, [visibleRange, chart, subdivision, speedMap])

  const yAt = (time: number) => judgmentY - (positionAt(time) - timelinePosition) / 1000 * pps
  const pointerTime = (clientY: number) => {
    const rect = laneRef.current!.getBoundingClientRect()
    const viewportPosition = positionAt(viewportTimeRef.current)
    const raw = timeAt(viewportPosition + (judgmentY - (clientY - rect.top)) / pps * 1000, viewportTimeRef.current)
    return snapToBeatLine(chart, raw, subdivision)
  }
  const [speedRange, setSpeedRange] = useState<[number, number] | null>(null)
  const drawSpeed = (event: React.PointerEvent) => {
    if (!onEffectDraw || event.button !== 0 || event.isPrimary === false) return
    event.preventDefault()
    event.stopPropagation()
    pointerCleanupRef.current()
    const start = pointerTime(event.clientY)
    setSpeedRange([start, start])
    const move = (e: PointerEvent) => {
      if (e.pointerId !== event.pointerId) return
      const end = pointerTime(e.clientY)
      setSpeedRange([Math.min(start, end), Math.max(start, end)])
    }
    const finish = (e: PointerEvent) => {
      if (e.pointerId !== event.pointerId) return
      cleanup()
      if (e.type === 'pointerup') {
        const end = pointerTime(e.clientY)
        onEffectDraw(Math.min(start, end), Math.max(start, end))
      }
    }
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') cleanup() }
    const cleanup = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', finish)
      window.removeEventListener('pointercancel', finish)
      window.removeEventListener('keydown', escape)
      window.removeEventListener('blur', cleanup)
      setSpeedRange(null)
      pointerCleanupRef.current = () => undefined
    }
    pointerCleanupRef.current = cleanup
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', finish)
    window.addEventListener('pointercancel', finish)
    window.addEventListener('keydown', escape)
    window.addEventListener('blur', cleanup)
  }
  const placeAtLane = (time: number, lane: number, keyboard = false) => {
    if (tool === 'region') { onRegionLine(time); return }
    if (tool === 'tempo') { onTempoLine(time); return }
    if (tool === 'shake') { onShakeLine?.(time); return }
    if (tool === 'effect') { onEffectLine(time); return }
    if (keyboard && holdStart && holdStart.lane !== lane) return
    const beatIndex = Math.round(beatAtTime(chart, time) * subdivision)
    const noteOnBeat = chart.notes.find((note) => Boolean(note.red) === redMode && note.lane === lane &&
      (keyboard ? Math.abs(note.time - time) < 0.01 : Math.round(beatAtTime(chart, note.time) * subdivision) === beatIndex))
    if (tool === 'delete') {
      if (keyboard && noteOnBeat) {
        onSelectionChange(new Set())
        onNotesChange(chart.notes.filter(note => note.id !== noteOnBeat.id))
      }
      return
    }
    if (noteOnBeat) {
      const next = new Set(selectedIds)
      if (next.has(noteOnBeat.id)) next.delete(noteOnBeat.id); else next.add(noteOnBeat.id)
      onSelectionChange(next); return
    }
    if (selectedIds.size) {
      onSelectionChange(new Set())
      if (!keyboard) return
    }
    if (tool === 'note') onNotesChange([...chart.notes, { id: uid(), lane, time, kind: 'note', ...(redMode ? { red: true } : {}) }])
    else if (!holdStart) onHoldStart({ lane, time })
    else {
      const start = Math.min(holdStart.time, time)
      const end = Math.max(holdStart.time, time)
      if (Math.abs(beatAtTime(chart, end) - beatAtTime(chart, start)) >= 0.5 / subdivision) onNotesChange([...chart.notes, { id: uid(), lane: holdStart.lane, time: start, endTime: end, kind: 'hold', ...(redMode ? { red: true } : {}) }])
      onHoldStart(null)
    }
  }
  const regionClick = (event: React.MouseEvent) => {
    if (tool !== 'region') return
    event.stopPropagation()
    if (!suppressRegionClickRef.current) onRegionLine(pointerTime(event.clientY))
    suppressRegionClickRef.current = false
  }
  const notePointerDown = (event: React.PointerEvent, id?: string) => {
    if (event.button !== 0 || (event.pointerType === 'touch' && event.isPrimary === false)) return
    if (id && Boolean(chart.notes.find((note) => note.id === id)?.red) !== redMode) return
    event.stopPropagation(); event.preventDefault()
    pointerCleanupRef.current()
    suppressRegionClickRef.current = false
    const regionMode = tool === 'region'
    const wasSelected = id !== undefined && selectedIds.has(id)
    const time = pointerTime(event.clientY)
    const canDragRegion = region?.end != null && (wasSelected || (id === undefined && time >= region.start && time <= region.end))
    const applyTool = (clientY: number) => {
      if (tool === 'tempo') onTempoLine(pointerTime(clientY))
      else if (tool === 'effect') onEffectLine(pointerTime(clientY))
      else if (tool === 'delete') onNotesChange(chart.notes.filter((note) => note.id !== id))
      else if (regionMode) onRegionLine(pointerTime(clientY))
      else if (id) onSelectionChange(new Set(selectedIds).add(id))
    }
    if (event.pointerType === 'touch' && !(regionMode ? canDragRegion && selectedIds.size > 0 : wasSelected && (tool === 'note' || tool === 'hold'))) {
      startPan(event, applyTool)
      return
    }
    if (tool === 'tempo' || tool === 'effect' || tool === 'delete') { applyTool(event.clientY); return }
    if (!regionMode && !id) return
    const nextSelection = new Set(selectedIds)
    if (!regionMode && !wasSelected) { nextSelection.add(id!); onSelectionChange(nextSelection) }
    const startX = event.clientX
    const startY = event.clientY
    const pointerId = event.pointerId
    const dragThreshold = event.pointerType === 'touch' ? TOUCH_DRAG_THRESHOLD : 3
    const rect = laneRef.current!.querySelector('.lanes')!.getBoundingClientRect()
    const canDrag = !regionMode || canDragRegion
    const selectedNotes = canDrag ? chart.notes.filter((note) => nextSelection.has(note.id) && Boolean(note.red) === redMode) : []
    const earliest = Math.min(...selectedNotes.map((note) => note.time))
    const latest = Math.max(...selectedNotes.map((note) => note.endTime ?? note.time))
    let didDrag = false
    const move = (moveEvent: globalThis.PointerEvent) => {
      if (moveEvent.pointerId !== pointerId) return
      if (!didDrag && Math.hypot(moveEvent.clientX - startX, moveEvent.clientY - startY) < dragThreshold) return
      didDrag = true
      if (regionMode) suppressRegionClickRef.current = true
      if (!selectedNotes.length) return
      const laneDelta = clamp(Math.round((moveEvent.clientX - startX) / (rect.width / 4)), -Math.min(...selectedNotes.map((note) => note.lane)), 3 - Math.max(...selectedNotes.map((note) => note.lane)))
      const requestedPosition = positionAt(earliest) - (moveEvent.clientY - startY) / pps * 1000
      const requestedTimeDelta = snapToBeatLine(chart, timeAt(requestedPosition, earliest), subdivision) - earliest
      const timeDelta = clamp(requestedTimeDelta, -Math.min(earliest, regionMode ? region!.start : earliest), chart.duration - Math.max(latest, regionMode ? region!.end! : latest))
      const preview: Record<string, { lane: number; time: number; endTime?: number }> = {}
      selectedNotes.forEach((note) => { preview[note.id] = { lane: clamp(note.lane + laneDelta, 0, 3), time: note.time + timeDelta, endTime: note.endTime === undefined ? undefined : note.endTime + timeDelta } })
      dragPreviewRef.current = preview; setDragPreview(preview)
    }
    const cleanup = () => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up)
      pointerCleanupRef.current = () => undefined
    }
    const up = (upEvent: globalThis.PointerEvent) => {
      if (upEvent.pointerId !== pointerId) return
      const preview = dragPreviewRef.current
      if (upEvent.type !== 'pointercancel' && didDrag && Object.keys(preview).length) {
        onNotesChange(notesRef.current.map((note) => preview[note.id] ? { ...note, ...preview[note.id] } : note))
        if (regionMode) onRegionMove?.(preview[selectedNotes[0].id].time - selectedNotes[0].time)
      } else if (!regionMode && upEvent.type !== 'pointercancel' && wasSelected) { const next = new Set(selectedIds); next.delete(id!); onSelectionChange(next) }
      if (regionMode && upEvent.type === 'pointercancel') suppressRegionClickRef.current = true
      dragPreviewRef.current = {}; setDragPreview({})
      cleanup()
    }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up)
    pointerCleanupRef.current = cleanup
  }
  const resizeHold = (event: React.PointerEvent<HTMLButtonElement>, edge: 'start' | 'end') => {
    if (event.button !== 0 || (event.pointerType === 'touch' && event.isPrimary === false)) return
    event.stopPropagation(); event.preventDefault()
    suppressRegionClickRef.current = true
    pointerCleanupRef.current()
    const holds = chart.notes.filter((note) => note.kind === 'hold' && selectedIds.has(note.id) && Boolean(note.red) === redMode)
    if (!holds.length) return
    const startY = event.clientY
    const pointerId = event.pointerId
    const move = (moveEvent: globalThis.PointerEvent) => {
      if (moveEvent.pointerId !== pointerId) return
      const anchor = edge === 'end' ? holds[0].endTime! : holds[0].time
      const requestedPosition = positionAt(anchor) - (moveEvent.clientY - startY) / pps * 1000
      const requestedDelta = snapToBeatLine(chart, timeAt(requestedPosition, anchor), subdivision) - anchor
      const minimumLength = 60_000 / bpmAtTime(chart, anchor) / subdivision
      const minDelta = edge === 'end' ? Math.max(...holds.map((note) => note.time + minimumLength - note.endTime!)) : Math.max(...holds.map((note) => -note.time))
      const maxDelta = edge === 'end' ? Math.min(...holds.map((note) => chart.duration - note.endTime!)) : Math.min(...holds.map((note) => note.endTime! - minimumLength - note.time))
      const delta = clamp(requestedDelta, minDelta, maxDelta)
      const preview: Record<string, { lane: number; time: number; endTime?: number }> = {}
      holds.forEach((note) => { preview[note.id] = { lane: note.lane, time: edge === 'start' ? note.time + delta : note.time, endTime: edge === 'end' ? note.endTime! + delta : note.endTime } })
      dragPreviewRef.current = preview; setDragPreview(preview)
    }
    const cleanup = () => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up)
      pointerCleanupRef.current = () => undefined
    }
    const up = (upEvent: globalThis.PointerEvent) => {
      if (upEvent.pointerId !== pointerId) return
      const preview = dragPreviewRef.current
      if (upEvent.type !== 'pointercancel' && Object.keys(preview).length) onNotesChange(notesRef.current.map((note) => preview[note.id] ? { ...note, ...preview[note.id] } : note))
      dragPreviewRef.current = {}; setDragPreview({})
      cleanup()
    }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up)
    pointerCleanupRef.current = cleanup
  }

  useEffect(() => {
    if (!laneRef.current) return
    const observer = new ResizeObserver((entries) => setLaneHeight(entries[0].contentRect.height))
    observer.observe(laneRef.current)
    return () => observer.disconnect()
  }, [])

  const renderSeekPreview = useCallback((time: number) => {
    const value = clamp(time, 0, chart.duration)
    previewingSeekRef.current = true
    pendingViewportTimeRef.current = value
    viewportTimeRef.current = value
    if (!seekFrameRef.current) {
      seekFrameRef.current = requestAnimationFrame(() => {
        seekFrameRef.current = 0
        setViewportTime(pendingViewportTimeRef.current)
      })
    }
  }, [chart.duration])

  const commitSeekPreview = useCallback(() => {
    window.clearTimeout(seekCommitTimerRef.current)
    if (!previewingSeekRef.current) return null
    if (seekFrameRef.current) {
      cancelAnimationFrame(seekFrameRef.current)
      seekFrameRef.current = 0
      setViewportTime(pendingViewportTimeRef.current)
    }
    previewingSeekRef.current = false
    onSeek(pendingViewportTimeRef.current)
    return pendingViewportTimeRef.current
  }, [onSeek])

  const startPan = (event: React.PointerEvent, onTap?: (clientY: number) => void) => {
    event.preventDefault()
    pointerCleanupRef.current()
    const touch = event.pointerType === 'touch'
    if (touch) suppressRegionClickRef.current = true
    const { pointerId, clientX: startX, clientY: startY } = event
    const startTime = viewportTimeRef.current
    const startPosition = positionAt(startTime)
    let moved = false
    let panning = false

    const move = (pointer: globalThis.PointerEvent) => {
      if (pointer.pointerId !== pointerId) return
      const deltaY = pointer.clientY - startY
      moved ||= touch && Math.hypot(pointer.clientX - startX, deltaY) >= TOUCH_DRAG_THRESHOLD
      if (!panning && (touch ? Math.abs(deltaY) < TOUCH_DRAG_THRESHOLD : deltaY === 0)) return
      panning = true
      window.clearTimeout(seekCommitTimerRef.current)
      renderSeekPreview(timeAt(startPosition + deltaY / pps * 1000, startTime))
    }
    const cleanup = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
      pointerCleanupRef.current = () => undefined
    }
    const end = (pointer: globalThis.PointerEvent) => {
      if (pointer.pointerId !== pointerId) return
      cleanup()
      if (pointer.type === 'pointercancel') {
        if (panning) {
          cancelAnimationFrame(seekFrameRef.current)
          seekFrameRef.current = 0
          previewingSeekRef.current = false
          pendingViewportTimeRef.current = currentTimeRef.current
          viewportTimeRef.current = currentTimeRef.current
          setViewportTime(currentTimeRef.current)
        }
        return
      }
      move(pointer)
      if (panning) commitSeekPreview()
      else if (!moved) onTap?.(startY)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
    pointerCleanupRef.current = cleanup
  }

  const lanePointerDown = (event: React.PointerEvent, lane: number) => {
    if (event.button !== 0 || (event.pointerType === 'touch' && event.isPrimary === false)) return
    if (tool === 'region') notePointerDown(event)
    else if (event.pointerType === 'touch') startPan(event, (clientY) => placeAtLane(pointerTime(clientY), lane))
    else placeAtLane(pointerTime(event.clientY), lane)
  }

  useImperativeHandle(ref, () => ({
    flushSeek: commitSeekPreview,
    pressLane(lane) {
      const time = commitSeekPreview() ?? currentTimeRef.current
      placeAtLane(snapToBeatLine(chart, time, subdivision), lane, true)
    },
  }))

  const handleWheel = useCallback((event: WheelEvent) => {
    if (event.shiftKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return
    event.preventDefault()
    if (event.ctrlKey) onZoomChange(clamp(Math.round(pps * (event.deltaY < 0 ? 1.12 : 1 / 1.12)), 90, 1320))
    else {
      const direction = event.deltaY < 0 ? 1 : -1
      renderSeekPreview(adjacentBeatLine(chart, viewportTimeRef.current, subdivision, direction))
      window.clearTimeout(seekCommitTimerRef.current)
      seekCommitTimerRef.current = window.setTimeout(commitSeekPreview, 90)
    }
  }, [chart, commitSeekPreview, onZoomChange, pps, renderSeekPreview, subdivision])
  useEffect(() => {
    const element = laneRef.current
    if (!element) return
    element.addEventListener('wheel', handleWheel, { passive: false })
    return () => element.removeEventListener('wheel', handleWheel)
  }, [handleWheel])
  useEffect(() => () => {
    window.clearTimeout(seekCommitTimerRef.current)
    cancelAnimationFrame(seekFrameRef.current)
    pointerCleanupRef.current()
  }, [])

  const densityBins = useMemo(() => {
    const count = 84
    const bins = Array.from({ length: count }, () => 0)
    for (const note of chart.notes) {
      const start = clamp(Math.floor(note.time / chart.duration * count), 0, count - 1)
      const end = clamp(Math.floor((note.endTime ?? note.time) / chart.duration * count), start, count - 1)
      for (let index = start; index <= end; index += 1) bins[index] += note.kind === 'hold' ? .55 : 1
    }
    const maximum = Math.max(1, ...bins)
    return bins.map((value) => value / maximum)
  }, [chart.duration, chart.notes])

  const regionAnchor = tool === 'region' ? chart.notes.find((note) => selectedIds.has(note.id) && dragPreview[note.id]) : undefined
  const regionDelta = regionAnchor ? dragPreview[regionAnchor.id].time - regionAnchor.time : 0
  const shakes = useMemo(() => trackShakes(chart.effects), [chart.effects])
  const shake = isPlaying && !preferences.reduceMotion ? shakeAt(shakes, timelineTime) : undefined
  const beatRows = lines.map((line) => {
    const position = ((line.index % subdivision) + subdivision) % subdivision
    const tone = line.major ? 'major' : subdivision === 3 || (subdivision % 2 === 0 && position === subdivision / 2) ? 'blue' : 'violet'
    const tempo = chart.bpmChanges.find((change) => Math.abs(change.time - line.time) < 0.01)
    return { line, top: yAt(line.time), tone, tempo }
  })

  return <section className="chart-editor-stage">
    <div className="editor-body" data-density-open={densityOpen}>
      <aside className="density-overview" aria-label={densityLabel}>
        <GameButton size="sm" className="density-toggle" title={densityLabel} aria-label={densityLabel}
          aria-pressed={densityOpen} onClick={() => setDensityOpen(open => !open)}>
          <ChartBar aria-hidden />
        </GameButton>
        {overlaps.times.length > 0 && <GameButton size="sm" className="editor-overlap-warning"
          aria-label={text(...editorOverlapCopy.locate)} title={text(...editorOverlapCopy.locate)}
          onClick={() => {
            const next = overlaps.times.find((position) => position > viewportTimeRef.current) ?? overlaps.times[0]
            renderSeekPreview(next)
            commitSeekPreview()
          }}><TriangleAlert aria-hidden /><span aria-live="polite">{overlaps.ids.size}</span></GameButton>}
        <div className="minimap" onPointerDown={(event) => {
          event.preventDefault(); pointerCleanupRef.current(); const minimap = event.currentTarget
          const pointerId = event.pointerId
          const seekAtPointer = (clientY: number) => { const rect = minimap.getBoundingClientRect(); renderSeekPreview((rect.bottom - clientY) / rect.height * chart.duration) }
          seekAtPointer(event.clientY)
          const move = (moveEvent: globalThis.PointerEvent) => { if (moveEvent.pointerId === pointerId) seekAtPointer(moveEvent.clientY) }
          const cleanup = () => {
            window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up)
            pointerCleanupRef.current = () => undefined
          }
          const up = (upEvent: globalThis.PointerEvent) => {
            if (upEvent.pointerId !== pointerId) return
            commitSeekPreview(); cleanup()
          }
          window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up)
          pointerCleanupRef.current = cleanup
        }}>
          <div className="density-bars">{densityBins.map((density, index) => <i key={index} style={{ width: `${density * 100}%`, opacity: density > 0 ? 1 : 0 }} />)}</div>
          <div className="minimap-window" style={{ bottom: `${clamp(timelineTime / chart.duration * 100, 0, 94)}%` }} />
        </div>
        <GameButton size="sm" className="speed-preview" aria-pressed={previewSpeed}
          title={text(editorEffects.previewHint.zh, editorEffects.previewHint.en)}
          onClick={() => setPreviewSpeed(value => !value)}>
          <Gauge aria-hidden />{text(editorEffects.speedPreview.zh, editorEffects.speedPreview.en)}
        </GameButton>
        <div className="editor-position">
          <span title={isPlaying ? text('播放中', 'Playing') : text('判定线', 'Judgment')}>{Number(bpmAtTime(chart, timelineTime).toFixed(2))} BPM</span>
          <time>{formatOverviewTime(timelineTime)} / {formatOverviewTime(chart.duration)}</time>
        </div>
      </aside>
      <div className="editor-track-space" data-scroll-region
        onContextMenu={event => event.preventDefault()}
        onPointerDownCapture={event => {
          if (event.pointerType !== 'mouse' || event.button !== 2) return
          event.stopPropagation()
          event.currentTarget.setPointerCapture?.(event.pointerId)
          startPan(event)
        }}>
        <div className="editor-shake-clip">
        <div className={`lane-editor ${tool === 'region' || tool === 'tempo' || tool === 'effect' || tool === 'shake' ? 'region-mode' : ''}`} ref={laneRef} style={{ width: laneWidth, transform: shakeTransform(shake) }}
          onPointerDownCapture={tool === 'effect' || tool === 'shake' ? (event) => {
            if ((event.target as Element).closest('.shake-marker, .effect-marker')) return
            if (tool === 'shake') {
              if (event.button !== 0 || event.isPrimary === false) return
              event.stopPropagation()
              if (event.pointerType === 'touch') startPan(event, y => onShakeLine?.(pointerTime(y)))
              else onShakeLine?.(pointerTime(event.clientY))
            } else drawSpeed(event)
          } : undefined}>
          <div className="editor-lane-keys" aria-hidden>{editorLaneKeys.map((key, lane) =>
            <span key={key}><kbd data-pending={holdStart?.lane === lane}>{key}</kbd></span>)}</div>
          <EffectMarkers previewSpeed={previewSpeed} selectedShake={selectedShake} effects={chart.effects} from={visibleRange.from} to={visibleRange.to} height={laneHeight} yAt={yAt} onEdit={onEffectEdit} onDraw={drawSpeed} />
          {speedRange && <div className="region-overlay speed-range" style={{ top: yAt(speedRange[1]), height: Math.max(2, yAt(speedRange[0]) - yAt(speedRange[1])) }} />}
          {region && <div className="region-overlay" style={{ top: yAt((region.end ?? region.start) + regionDelta), height: Math.max(2, yAt(region.start + regionDelta) - yAt((region.end ?? region.start) + regionDelta)) }} />}
          <div className="beat-layer">{beatRows.map(({ line, top, tone, tempo }) =>
            <div key={line.index} className={`beat-line ${tone}${tempo ? ' tempo-change' : ''}`} style={{ top }} />,
          )}</div>
          <div className="beat-labels">{beatRows.map(({ line, top, tempo }) => (line.major || tempo) && (
            <div key={line.index} className="beat-label-row" style={{ top }}>
              {line.major && <span>{Math.floor(line.beat) + 1}</span>}
              {tempo && <b>{tempo.bpm} BPM</b>}
            </div>
          ))}</div>
          <div className="lanes">{[0, 1, 2, 3].map((lane) => <div className={`edit-lane lane-${lane}`} key={lane} onPointerDown={(event) => lanePointerDown(event, lane)} onClick={regionClick} />)}</div>
          <div className="notes-layer">{visibleNotes.map((originalNote) => {
            const note = dragPreview[originalNote.id] ? { ...originalNote, ...dragPreview[originalNote.id] } : originalNote
            const y = yAt(note.time); const endY = note.kind === 'hold' ? yAt(note.endTime!) : y
            if (y < -150 || endY > laneHeight) return null
            const description = [
              overlaps.ids.has(note.id) && text(...editorOverlapCopy.note),
              note.disabled && text(...notePropertiesCopy.disabled),
              note.animation && text('自定义特效', 'Custom effects'),
              note.visualOnly && text(...notePropertiesCopy.visual),
            ].filter(Boolean).join(' · ')
            return <div key={note.id} title={description || undefined} data-animation={note.animation ? true : undefined} data-visual-only={note.visualOnly} data-disabled={note.disabled}
              className={`editor-note ${note.kind} ${note.red ? 'red-zone' : ''} ${Boolean(note.red) !== redMode ? 'inactive-mode' : ''} ${selectedIds.has(note.id) ? 'selected' : ''} ${tool === 'delete' ? 'deletable' : ''}`} onPointerDown={(event) => notePointerDown(event, note.id)} onClick={regionClick} style={{ left: `${note.lane * 25 + 1.6}%`, top: note.kind === 'hold' ? endY : y - 7, height: note.kind === 'hold' ? Math.max(16, y - endY + 12) : 14, '--lane': note.red ? 'var(--red-zone)' : LANE_COLORS[note.lane] } as React.CSSProperties}>
              <div className="editor-note-body" aria-hidden><i /></div>
              {note.kind === 'hold' && selectedIds.has(note.id) && Boolean(note.red) === redMode && <>
                <button className="hold-resize-handle end" aria-label={text('调整 Hold 终点', 'Adjust Hold end')} onPointerDown={(event) => resizeHold(event, 'end')} />
                <button className="hold-resize-handle start" aria-label={text('调整 Hold 起点', 'Adjust Hold start')} onPointerDown={(event) => resizeHold(event, 'start')} />
              </>}
            </div>
          })}{holdStart && <div className="hold-pending" style={{ left: `${holdStart.lane * 25 + 2}%`, top: yAt(holdStart.time) - 8, '--lane': redMode ? 'var(--red-zone)' : LANE_COLORS[holdStart.lane] } as React.CSSProperties} />}</div>
          <div className="judgment-line" style={{ top: judgmentY }} />
        </div>
        </div>
      </div>
    </div>
  </section>
}
