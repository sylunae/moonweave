import { describe, expect, it } from 'vitest'
import {
  getPlaytestHorizon, getPlaytestLaneCenterPercent, getPlaytestLanePositionPercent,
  getPlaytestTrackHalfWidth, getPlaytestViewportGeometry, JUDGMENT_LINE_Y, resolvePlaytestTrackLayout, TOUCH_LANE_START_Y,
} from '@/features/playtest/playtestGeometry'

describe('playtest perspective compensation', () => {
  it('shortens the visible time horizon as the lane becomes vertical', () => {
    const vertical = getPlaytestHorizon(1_400, 7, 0)
    const tilted = getPlaytestHorizon(1_400, 7, 45)
    expect(vertical).toBeLessThan(tilted)
    expect(tilted).toBeCloseTo(1_400)
  })

  it('narrows the track and keeps lane centers symmetric as tilt decreases', () => {
    expect(getPlaytestTrackHalfWidth(0)).toBeCloseTo(0.62)
    expect(getPlaytestTrackHalfWidth(45)).toBeCloseTo(0.86)
    expect(getPlaytestLaneCenterPercent(0, 0)).toBeCloseTo(26.75)
    expect(getPlaytestLaneCenterPercent(3, 0)).toBeCloseTo(73.25)
  })

  it('clamps out-of-range tilt before deriving geometry', () => {
    expect(getPlaytestTrackHalfWidth(-10)).toBeCloseTo(getPlaytestTrackHalfWidth(0))
    expect(getPlaytestTrackHalfWidth(60)).toBeCloseTo(getPlaytestTrackHalfWidth(45))
  })

  it('tilts automatically only on landscape phones', () => {
    expect(resolvePlaytestTrackLayout(false, false, 'auto')).toBe('compact')
    expect(resolvePlaytestTrackLayout(true, false, 'auto')).toBe('portrait')
    expect(resolvePlaytestTrackLayout(false, true, 'auto')).toBe('tilted')
    expect(resolvePlaytestTrackLayout(true, true, 'auto')).toBe('portrait')
  })

  it.each([true, false])('honors manual layouts in both orientations (phone: %s)', phone => {
    expect(resolvePlaytestTrackLayout(false, phone, 'vertical')).toBe('compact')
    expect(resolvePlaytestTrackLayout(true, phone, 'vertical')).toBe('portrait')
    expect(resolvePlaytestTrackLayout(false, phone, 'tilted')).toBe('tilted')
    expect(resolvePlaytestTrackLayout(true, phone, 'tilted')).toBe('tilted')
  })

  it('bounds desktop vertical width and scales travel time with height', () => {
    const short = getPlaytestViewportGeometry('compact', 0, 7, 1_200, 600)
    const tall = getPlaytestViewportGeometry('compact', 0, 7, 2_400, 900)
    expect(short.halfWidth * 1_200).toBeCloseTo(318)
    expect(tall.halfWidth * 2_400).toBeCloseTo(360)
    expect(tall.horizon / short.horizon).toBeCloseTo(1.5)
  })

  it('widens the landscape track while retaining all four touch lanes inside the stage', () => {
    const width = 932
    const height = 390
    const { halfWidth } = getPlaytestViewportGeometry('tilted', 45, 7, width, height)
    expect(halfWidth * width).toBeCloseTo(741)
    expect(getPlaytestLanePositionPercent(0, 45, 1, halfWidth)).toBeGreaterThan(0)
    expect(getPlaytestLanePositionPercent(4, 45, 1, halfWidth)).toBeLessThan(100)
  })

  it.each([[390, 0], [480, 0], [600, 60]])('centers the portrait track at viewport width %i with %ipx side gaps', (width, gap) => {
    const { halfWidth } = getPlaytestViewportGeometry('portrait', 0, 7, width, 844)
    const left = getPlaytestLanePositionPercent(0, 0, JUDGMENT_LINE_Y, halfWidth)
    const right = getPlaytestLanePositionPercent(4, 0, JUDGMENT_LINE_Y, halfWidth)
    expect(left * width / 100).toBeCloseTo(gap)
    expect((100 - right) * width / 100).toBeCloseTo(gap)
  })

  it('aligns projected touch lanes with the track in either orientation', () => {
    const landscape = getPlaytestViewportGeometry('tilted', 45, 7, 844, 390)
    const portrait = getPlaytestViewportGeometry('portrait', 0, 7, 390, 844)
    const landscapeEdge = (y: number) => getPlaytestLanePositionPercent(0, 45, y, landscape.halfWidth)
    const portraitEdge = (y: number) => getPlaytestLanePositionPercent(0, 0, y, portrait.halfWidth)
    expect(landscapeEdge(TOUCH_LANE_START_Y)).toBeGreaterThan(landscapeEdge(JUDGMENT_LINE_Y))
    expect(landscapeEdge(JUDGMENT_LINE_Y)).toBeGreaterThan(landscapeEdge(1))
    expect(landscapeEdge(1)).toBeGreaterThan(0)
    expect(portraitEdge(TOUCH_LANE_START_Y)).toBe(0)
    expect(portraitEdge(1)).toBe(portraitEdge(TOUCH_LANE_START_Y))
  })
})
