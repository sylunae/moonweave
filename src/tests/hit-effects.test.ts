import { hitPeakCurve } from '@/features/playtest/hitVolume'
import { hitSoundIds, normalizePreferences } from '@/app/preferences'
import { expect, it, vi } from 'vitest'
import { HitEffects } from '@/features/playtest/hitEffects'
import { HitSound } from '@/features/playtest/hitSound'

function shapes(hits: HitEffects, time: number) {
  const count = hits.build(time, .14)
  return Array.from({ length: count }, (_, index) => hits.data.slice(index * 8, index * 8 + 8))
}

it('anchors both layouts at the same lane and limits vertical spread', () => {
  const beams = [0, 1].map(tilt => {
    const hits = new HitEffects(tilt, false)
    hits.hit(3, false, false, 0)
    const quads = shapes(hits, 55)
    expect(quads[0][0]).toBe(1.5)
    const cell = quads.find(q => q[4] === -1)!
    const beam = quads.find(q => q[4] === 1)!
    expect(cell[1]).toBe(0)
    expect(beam[1] - beam[3]).toBeCloseTo(cell[3])
    expect(quads.some(q => q[4] === 2)).toBe(false)
    return quads.find(q => q[4] === 1)!
  })
  for (const beam of beams) {
    expect(beam[2]).toBe(.5)
  }
  expect(beams[0][7]).toBe(0)
  expect(beams[1][7]).toBeGreaterThan(0)
  expect(beams[0][3]).toBeLessThan(beams[1][3])
})

it('keeps outgoing trails on repeated hits and bounds the mobile pool', () => {
  const hits = new HitEffects(1, true)
  hits.hit(0, false, false, 0)
  hits.hit(0, false, false, 65)
  expect(shapes(hits, 115).filter(q => q[4] >= 3).length).toBeGreaterThan(26)
  for (let i = 0; i < 80; i++) hits.hit(i % 4, false, false, 140)
  expect(shapes(hits, 190).filter(q => q[4] >= 3)).toHaveLength(128)
  expect(shapes(hits, 570)).toHaveLength(0)
})

it('holds a contact, pulses and releases without a second tap', () => {
  const hits = new HitEffects(0, false)
  hits.hit(1, true, false, 0)
  hits.sustain(2, 0)
  const contactPower = (time: number) => shapes(hits, time).find(q => q[4] === -1)![5]
  const contact = contactPower(450)
  hits.pulse(1, 510)
  expect(contactPower(510)).toBeGreaterThan(contact)
  hits.finish(1, 600)
  expect(shapes(hits, 655).some(q => q[4] === 4)).toBe(true)
  expect(shapes(hits, 1030)).toHaveLength(0)
  hits.reset()
  hits.sustain(2, 1200)
  hits.sustain(0, 1350)
  expect(shapes(hits, 1351)).toHaveLength(0)
})

it('retains only contact feedback with reduced motion and yields to custom atlases', () => {
  const hits = new HitEffects(0, false)
  hits.reduced = true
  hits.hit(0, false, false, 0)
  hits.padHalfHeight = .078
  const contact = shapes(hits, 42)
  expect(contact.map(q => q[4])).toEqual([-1])
  expect(contact[0][3]).toBeCloseTo(.078)
  expect(shapes(hits, 100)).toHaveLength(0)
  hits.sustain(1, 200)
  expect(shapes(hits, 500)).toHaveLength(1)
  hits.enabled = false
  expect(shapes(hits, 510)).toHaveLength(0)
})

it('decodes once and mixes independent chord voices through one peak limiter', async () => {
  const start = vi.fn()
  const close = vi.fn(async () => {})
  const decodeAudioData = vi.fn(async () => ({}))
  const limiter = { connect: vi.fn(), curve: null }
  const output = { gain: {}, connect: vi.fn(), disconnect: vi.fn() }
  const connectVoice = vi.fn()
  const context = {
    state: 'running', currentTime: 0, close, decodeAudioData, destination: {},
    createBufferSource: vi.fn(() => ({ start, playbackRate: {}, connect: (gain: GainNode) => gain })),
    createWaveShaper: vi.fn(() => limiter),
    createGain: vi.fn(() => ({ gain: {}, connect: connectVoice, disconnect: vi.fn() })).mockReturnValueOnce(output),
  }
  vi.stubGlobal('AudioContext', function () { return context })
  try {
    const sound = new HitSound()
    await sound.unlock()
    await sound.unlock()
    sound.play('tap')
    sound.play('tap')
    sound.play('hold')
    context.currentTime = .004
    sound.play('release')
    expect(decodeAudioData).toHaveBeenCalledTimes(1)
    expect(context.createBufferSource).toHaveBeenCalledTimes(4)
    expect(start.mock.calls.flat()).toEqual([0, 0, 0, .004])
    expect(connectVoice.mock.calls.flat()).toEqual([output, output, output, output])
    expect(context.createWaveShaper).toHaveBeenCalledOnce()
    expect(output.connect).toHaveBeenCalledWith(limiter)
    expect(limiter.curve).toEqual(hitPeakCurve())
    expect(limiter.connect).toHaveBeenCalledWith(context.destination)
    sound.dispose()
    expect(close).toHaveBeenCalledOnce()
  } finally {
    vi.unstubAllGlobals()
  }
})

it('restores the selected hit and schedules the full preview for each choice', async () => {
  expect(hitSoundIds).toEqual(['A', 'B', 'E', 'G'])
  for (const hitSound of [undefined, 'C', 'D', 'F', 'original', 'unknown']) {
    expect(normalizePreferences({ hitSound }).hitSound).toBe('A')
  }
  const start = vi.fn()
  vi.stubGlobal('AudioContext', class {
    state = 'running'
    currentTime = 1
    async decodeAudioData() { return {} }
    async close() {}
    createBufferSource() { return { start, playbackRate: {}, connect: () => ({ connect() {} }) } }
    createWaveShaper() { return { connect() {} } }
    createGain() { return { gain: {}, connect() {}, disconnect() {} } }
  })
  try {
    for (const id of hitSoundIds) {
      const stored = JSON.stringify(normalizePreferences({ hitSound: id }))
      expect(normalizePreferences(JSON.parse(stored)).hitSound).toBe(id)
      const player = new HitSound(id)
      start.mockClear()
      await player.preview(true)
      expect(start.mock.calls.flat()).toEqual([1, 1.25, 1.5, 1.75, 1.875, 2, 2.125, 2.25])
      player.dispose()
    }
  } finally {
    vi.unstubAllGlobals()
  }
})

it('keeps hit volume independent and adjusts scheduled hits through one output', async () => {
  expect(normalizePreferences({}).hitSoundVolume).toBe(150)
  expect(normalizePreferences({ hitSoundVolume: -1 }).hitSoundVolume).toBe(0)
  expect(normalizePreferences({ hitSoundVolume: 100 }).hitSoundVolume).toBe(100)
  expect(normalizePreferences({ hitSoundVolume: 400 }).hitSoundVolume).toBe(300)
  const levels: { value: number }[] = []
  vi.stubGlobal('AudioContext', class {
    state = 'running'
    currentTime = 0
    async decodeAudioData() { return {} }
    async close() {}
    createBufferSource() { return { start() {}, playbackRate: {}, connect: () => ({ connect() {} }) } }
    createWaveShaper() { return { connect() {} } }
    createGain() {
      const gain = { value: 1 }
      levels.push(gain)
      return { gain, connect() {}, disconnect() {} }
    }
  })
  try {
    const player = new HitSound()
    player.setVolume(65)
    await player.preview(true)
    expect(levels[0].value).toBe(.65)
    const attacks = levels.slice(1).map(g => g.value)
    player.setVolume(0)
    expect(levels[0].value).toBe(0)
    player.setVolume(300)
    expect(levels[0].value).toBe(3)
    expect(levels.slice(1).map(g => g.value)).toEqual(attacks)
    player.dispose()
  } finally {
    vi.unstubAllGlobals()
  }
})

it('preserves low level transients and bounds boosted hit peaks', () => {
  const curve = hitPeakCurve()
  expect(curve[2048]).toBe(0)
  expect(curve[2304]).toBe(.5)
  expect(curve[1792]).toBe(-.5)
  expect(Math.max(...curve)).toBeLessThan(1)
  expect(Math.min(...curve)).toBeGreaterThan(-1)
})

it('lights the full pressed lane and fades on release even for custom atlases', () => {
  const fx = new HitEffects(1, false)
  expect(fx.build(0, .3, 1)).toBe(1)
  expect(fx.data[4]).toBe(-2)
  expect(fx.data[3]*2*.3).toBeCloseTo(1)
  fx.hit(0, false, false, 0)
  const count = fx.build(60, .3, 1)
  const types = Array.from({ length: count }, (_, i) => fx.data[i*8+4])
  expect(types).toContain(-2)
  expect(types).toContain(1)
  fx.enabled = false
  expect(fx.build(90, .3, 1)).toBe(1)
  fx.releaseKey(0, 90)
  expect(fx.build(140, .3)).toBe(1)
  expect(fx.build(201, .3)).toBe(0)
  fx.reduced = true
  expect(fx.build(210, .3, 1)).toBe(1)
  expect(fx.data[4]).toBe(-1)
})

it.each([.1,.26,.325,.5])('bounds the hit beam at lane/height ratio %f', ratio => {
  const fx = new HitEffects(1, false)
  fx.hit(0, false, false, 0)
  const count = fx.build(60, ratio, 1)
  const index = Array.from({ length: count }, (_, i) => i*8).find(i => fx.data[i+4] === 1)!
  expect((fx.data[index+1]+fx.data[index+3])*ratio).toBeLessThanOrEqual(.24501)
})

it('mixes fine dust, sparse stars and threads and reduces chord bloom without dimming the attack', () => {
  const fx = new HitEffects(1, false)
  fx.hit(0, false, false, 0)
  const solo = shapes(fx, 45)
  const power = (items: typeof solo, kind: number) => items.find(item => item[4] === kind)![5]
  expect([3,4,5].map(kind => solo.filter(item => item[4] === kind).length)).toEqual([20,3,3])
  for (const lane of [1,2,3]) fx.hit(lane, false, false, 0)
  const chord = shapes(fx, 45)
  expect(power(chord, 1)).toBeLessThan(power(solo, 1))
  expect(power(chord, -1)).toBe(power(solo, -1))
})

it('separates attack, beam, starlight and the lingering contact without a lower arc', () => {
  const random = vi.spyOn(Math, 'random').mockReturnValue(.5)
  try {
    const fx = new HitEffects(1, false)
    fx.hit(1, false, false, 0)
    const at = (time: number, type: number) => shapes(fx, time).filter(q => q[4] === type)
    expect(at(20, 0)).toHaveLength(1)
    expect(at(65, 0)).toHaveLength(0)
    expect(at(65, .25)).toHaveLength(1)
    expect(at(45, 5)[0][7]).toBeLessThan(at(100, 5)[0][7])
    expect(at(120, 4)[0][2]).toBeGreaterThan(at(45, 4)[0][2])
    expect(at(120, 4)[0][2]).toBeGreaterThan(at(190, 4)[0][2])
    expect(at(105, 1)[0][5]).toBe(1)
    expect(at(190, 1)[0][5]).toBeLessThan(.4)
    expect(at(240, 1)).toHaveLength(0)
    expect(at(260, -1)).toHaveLength(1)
    expect(at(330, 3).length).toBeGreaterThan(0)
    for (let t = 0; t < 440; t += 8) expect(at(t, 2)).toHaveLength(0)
  } finally { random.mockRestore() }
})

it('tracks the next hold tick and clears flow on release, reset and reduced motion', () => {
  const fx = new HitEffects(0, false)
  fx.sustain(1, 0)
  fx.approachTick(0, 200)
  expect(fx.holdFlow[0]).toBe(-1)
  fx.approachTick(0, 77.5)
  expect(fx.holdFlow[0]).toBe(.5)
  fx.sustain(0, 100)
  expect(fx.holdFlow[0]).toBe(-1)
  fx.sustain(1, 200)
  fx.approachTick(0, 10)
  fx.reset()
  expect(fx.holdFlow[0]).toBe(-1)
  fx.reduced = true
  fx.approachTick(0, 12)
  expect(fx.holdFlow[0]).toBe(-1)
})

it('keeps rapid alternating attacks independent of earlier chords', () => {
  const fx = new HitEffects(1, false)
  for (let i = 0; i < 4; i++) fx.hit(i, false, false, i*30)
  const beams = shapes(fx, 135).filter(q => q[4] === 1)
  expect(beams.map(q => q[5])).toEqual([expect.closeTo(100/130), 1, 1, 1])
})

it.each([0, 1])('keeps the hold contact and stream in front of notes at tilt %i', tilt => {
  const fx = new HitEffects(tilt, true)
  fx.padHalfHeight = .09
  fx.hit(2, true, false, 0)
  fx.sustain(4, 0)
  shapes(fx, 500)
  const items = shapes(fx, 545)
  const back = items.slice(0, fx.backgroundCount)
  const front = items.slice(fx.backgroundCount)
  expect(back.map(q => q[4])).toEqual([-2, 1])
  expect(front.map(q => q[4])).toEqual(expect.arrayContaining([-1, .25, 1, 3, 4, 5]))
  const cell = front.find(q => q[4] === -1)!
  expect(Array.from(cell.slice(0, 4))).toEqual([.5, 0, .5, expect.closeTo(.09)])
  const foot = front.find(q => q[4] === 1)!
  expect(foot[1]-foot[3]).toBeCloseTo(cell[3])
  expect(foot[3]).toBeLessThan(back[1][3])
  fx.finish(2, 600)
  expect(shapes(fx, 1100)).toHaveLength(0)
  expect(fx.backgroundCount).toBe(0)
})
