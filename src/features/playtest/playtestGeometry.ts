const MAX_LANE_TILT = 45
export const TRACK_TOP_SCALE_RANGE = 0.82
export const JUDGMENT_LINE_Y = 0.86
export const TOUCH_LANE_START_Y = 0.56
export const PLAYTEST_HORIZON_MS = 1_400
const VERTICAL_TRACK_HALF_WIDTH = 0.62
const TILTED_TRACK_HALF_WIDTH = 0.86
// Limit the combined width of all four lanes at the judgment plane (CSS pixels).
const TILTED_TRACK_MAX_WIDTH = 1080
const PORTRAIT_TRACK_MAX_WIDTH = 480
export type PlaytestTrackLayout = 'tilted' | 'portrait' | 'compact'

export function resolvePlaytestTrackLayout(portrait: boolean, phone: boolean, mode: 'auto' | 'tilted' | 'vertical'): PlaytestTrackLayout {
  if (mode === 'tilted' || (mode === 'auto' && phone && !portrait)) return 'tilted'
  return portrait ? 'portrait' : 'compact'
}

export function normalizeLaneTilt(laneTilt: number) {
  return Math.min(1, Math.max(0, laneTilt / MAX_LANE_TILT))
}

export const NOTE_LANE_FILL = .86

// CSS pixels at the judgment plane, independent of DPR and render scale.
export function noteHeadHeight(laneWidth: number, viewportHeight: number) {
  return Math.min(48, viewportHeight * .07, Math.max(10, laneWidth * NOTE_LANE_FILL * .27))
}

export function judgmentGrid(width: number, height: number, halfWidth: number, laneTilt: number) {
  const halfHeight = noteHeadHeight(width * halfWidth / 4, height) / 2
  const edge = (side: number) => {
    const y = JUDGMENT_LINE_Y + side * halfHeight / height
    return [0, 1, 2, 3, 4].map(i => getPlaytestLanePositionPercent(i, laneTilt, y, halfWidth) * width / 100)
  }
  return { top: edge(-1), bottom: edge(1), height: halfHeight * 2 }
}

function judgmentLineSpeedScale(normalizedTilt: number) {
  const topScale = 1 - normalizedTilt * TRACK_TOP_SCALE_RANGE
  if (normalizedTilt < 0.0001) return 1
  return -Math.log(topScale) / (1 - topScale)
}

export function getPlaytestHorizon(baseHorizon: number, scrollSpeed: number, laneTilt: number) {
  const tilt = normalizeLaneTilt(laneTilt)
  const currentSpeedScale = judgmentLineSpeedScale(tilt)
  const referenceSpeedScale = judgmentLineSpeedScale(1)
  return baseHorizon * (7 / Math.max(4, scrollSpeed)) * currentSpeedScale / referenceSpeedScale
}

export function getPlaytestTrackHalfWidth(laneTilt: number) {
  const tilt = normalizeLaneTilt(laneTilt)
  return VERTICAL_TRACK_HALF_WIDTH + (TILTED_TRACK_HALF_WIDTH - VERTICAL_TRACK_HALF_WIDTH) * tilt
}

export function getPlaytestTrackScale(laneTilt: number, screenY: number) {
  const topScale = 1 - normalizeLaneTilt(laneTilt) * TRACK_TOP_SCALE_RANGE
  return topScale + (1 - topScale) * screenY / JUDGMENT_LINE_Y
}

export function getPlaytestLanePositionPercent(lane: number, laneTilt: number, screenY: number, halfWidth: number) {
  return 50 + (lane / 2 - 1) * halfWidth * getPlaytestTrackScale(laneTilt, screenY) * 50
}

export function getPlaytestLaneCenterPercent(lane: number, laneTilt: number, halfWidth = getPlaytestTrackHalfWidth(laneTilt)) {
  return getPlaytestLanePositionPercent(lane + 0.5, laneTilt, JUDGMENT_LINE_Y, halfWidth)
}

export function getPlaytestViewportGeometry(
  layout: PlaytestTrackLayout, laneTilt: number, scrollSpeed: number, width: number, height: number, phone = false,
) {
  const horizon = getPlaytestHorizon(PLAYTEST_HORIZON_MS, scrollSpeed, laneTilt)
  // Fit the widest projected edge to the phone, independent of its aspect ratio.
  const fitPhone = phone && width > height
  if (layout === 'tilted') {
    // Keep the full projection inside the stage while limiting the width on ultrawide viewports.
    const projectedWidthLimit = 0.98 / getPlaytestTrackScale(laneTilt, 1)
    if (fitPhone) return { halfWidth: projectedWidthLimit, horizon }
    const halfWidth = Math.min(getPlaytestTrackHalfWidth(laneTilt), projectedWidthLimit, Math.min(TILTED_TRACK_MAX_WIDTH, height * 1.3) / width)
    return { halfWidth, horizon }
  }
  const halfWidth = layout === 'portrait'
    ? Math.min(1, PORTRAIT_TRACK_MAX_WIDTH / width)
    : fitPhone ? 0.98 : Math.min(0.72, 360 / width, height * 0.53 / width)
  // Scale travel time with the visible distance to keep linear fall speed
  // comparable across different window heights.
  return { halfWidth, horizon: horizon * Math.min(1.6, Math.max(0.65, height / 600)) }
}
