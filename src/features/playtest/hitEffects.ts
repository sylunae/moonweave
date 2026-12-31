import { noteHeadHeight, JUDGMENT_LINE_Y, TRACK_TOP_SCALE_RANGE } from './playtestGeometry'

// Positions use judgment-line lane widths. The floor recedes into the track;
// rising light fans away from center. At zero tilt both transforms are identity.
export const hitVertex = `#version 300 es
layout(location=0) in vec4 rect;
layout(location=1) in vec4 style;
uniform vec4 geometry;
out vec2 uv;
flat out vec3 material;
flat out vec4 detail;
void main() {
  uv = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2.0 - 1.0;
  material = style.xyz;
  detail = vec4(style.w,rect.x,0.,0.);
  if (style.x == 5.) {
    // Evaluate the same curved trajectory at the head and at a delayed time.
    // rect holds origin X, lateral travel, curvature and rise in lane widths.
    float t = style.w;
    float past = max(0., t-.32*(1.-t*t));
    float head = t*(2.-t);
    float tail = past*(2.-past);
    float d = mix(tail,head,.5+.5*uv.y);
    float bend = rect.z*(head-tail)*(head-tail);
    float width = .027 + abs(bend)*.25;
    float x = rect.x+rect.y*d+rect.z*(d*(1.-d)-(head-d)*(d-tail));
    gl_Position = vec4((x+geometry.w+uv.x*width)*geometry.x,
      1.-2.*${JUDGMENT_LINE_Y}+2.*d*rect.w*geometry.y,0.,1.);
    detail = vec4(bend,width,(head-tail)*rect.w,0.);
    return;
  }
  vec2 p = uv * rect.zw;
  bool beam = style.x == 1.;
  float angle = beam ? 0. : style.w;
  if (style.x == 4.) angle = .22*sin(17.*rect.x+2.*style.w);
  float c = cos(angle), s = sin(angle);
  p = rect.xy + mat2(c,s,-s,c)*p;
  p.x += geometry.w;
  float y = p.y * geometry.y;
  float projection = 1.0 - y * geometry.z * ${TRACK_TOP_SCALE_RANGE} / ${JUDGMENT_LINE_Y};
  if (beam) {
    // Both bottom corners share the grid's projected upper edge.
    float base = rect.y - rect.w;
    p.x *= 1. - base * geometry.y * geometry.z * ${TRACK_TOP_SCALE_RANGE} / ${JUDGMENT_LINE_Y}
         + (p.y-base) * style.w;
  }
  else if (style.x < 2.5) p.x *= projection;
  // Keep the full-width lane wash linear in screen Y even at steep tilt.
  gl_Position = vec4(p.x * geometry.x, 1.0 - 2.0 * ${JUDGMENT_LINE_Y} + 2.0*y, 0., 1.);
}`

export const hitFragment = `#version 300 es
precision highp float;
in vec2 uv;
flat in vec3 material;
flat in vec4 detail;
uniform vec3 cyan;
uniform vec3 violet;
out vec4 color;
void main() {
  vec2 p = abs(uv);
  // Increase chroma in the light without recoloring the note palette.
  vec3 amethyst = clamp(violet * vec3(.83,.44,1.35),0.,1.);
  vec3 ice = clamp(cyan * vec3(.35,1.28,1.26),0.,1.);
  vec3 tint = mix(amethyst,ice,material.z);
  vec3 light;
  if (material.x < -1.5) {
    float y = .5 + .5*uv.y;
    float distanceY = abs(y - ${1-JUDGMENT_LINE_Y});
    float bloom = exp(-6.*distanceY*distanceY);
    light = tint * (.14 + .22*(1.-y) + .48*bloom);
  } else if (material.x < -0.5) {
    // The contact pad remains legible after the hot seam disappears.
    vec2 dist = (1.-p)/max(fwidth(uv),vec2(.0001));
    float edge = min(dist.x,dist.y);
    float rim = 1.-smoothstep(.4,2.6,edge);
    light = mix(tint,ice,.18*(1.-uv.y))*(.55+.12*uv.y+.27*exp(-.32*edge))
          + mix(tint,vec3(1.),.55)*rim*.92;
  } else if (material.x < 0.5) {
    // Focus the silver flash in the middle. Only colored mist reaches the edges.
    float core = exp(-3.6*p.x*p.x - 10.*p.y*p.y);
    float halo = exp(-2.9*p.x*p.x - 4.8*p.y*p.y);
    vec3 fringe = mix(ice,tint,smoothstep(.0,.7,p.x));
    float white = material.x == 0. ? 1.38*core : 0.;
    light = (vec3(white) + fringe*.86*halo)*(1.-smoothstep(.8,1.,p.x));
  } else if (material.x < 1.5) {
    float h = .5+.5*uv.y;
    float center = exp(-3.8*p.x*p.x);
    float mist = exp(-9.*h*h)*center;
    float rim = 1.-smoothstep(.0,.027,abs(p.x-.935));
    float veil = .5+.5*cos(uv.x*8.+detail.y*5.+h*2.6);
    vec3 high = mix(amethyst*vec3(.46,.58,1.),ice,material.z);
    vec3 beam = mix(tint,high,smoothstep(.06,.65,h));
    float falloff = (1.-smoothstep(.25,1.,h))*(1.-.23*h);
    light = beam*(.76+.14*center+.11*veil+.24*rim)
          + mix(ice,vec3(1.),.32)*mist*.39;
    light *= falloff*(1.-smoothstep(.91,1.,p.x));
  } else if (material.x < 3.5) {
    // Round grains with a soft corona.
    float r2 = dot(p,p);
    light = mix(tint,vec3(1.),.78)*exp(-10.*r2) + tint*.32*exp(-4.*r2);
  } else if (material.x < 4.5) {
    // A few pinpoints catch the light in slender, crossed rays.
    float r2 = dot(p,p);
    float flare = detail.x;
    vec2 arms = exp(-p*p*160.) * (1.-smoothstep(vec2(.0),vec2(1.),p.yx));
    light = tint*.45*exp(-5.*r2) + mix(tint,vec3(1.),.86)
          * (exp(-40.*r2)+flare*(arms.x+arms.y));
  } else {
    // Offset the chord back onto the parabola. Fade and narrow toward the tail.
    float f = .5+.5*uv.y;
    float dx = uv.x*detail.y - detail.x*f*(1.-f);
    float aa = max(.001, .65*fwidth(dx));
    float width = .005*f;
    float filament = 1.-smoothstep(width,width+aa,abs(dx));
    vec2 delta = vec2(dx,(1.-f)*detail.z);
    float tip = exp(-dot(delta,delta)*5400.);
    light = mix(tint,vec3(1.),.42)*filament*f + vec3(1.)*tip;
  }
  light *= material.y;
  color = vec4(light, max(light.r,max(light.g,light.b)));
}`

const stride = 8
const emptyLane = () => ({
  released: -Infinity, burst: -Infinity, power: 0, hue: 0, held: false, tick: -Infinity, next: 0,
  chord: -Infinity, gain: 1, thread: true,
})
const DUST = 3, STAR = 4, THREAD = 5
const emptyParticle = () => ({
  kind: DUST, lane: 0, start: -Infinity, life: 0, x: 0, dx: 0, dy: 0, size: 0, stretch: 0, spin: 0, hue: 0, power: 0,
})

export class HitEffects {
  private readonly lanes = Array.from({ length: 4 }, emptyLane)
  private readonly particles: ReturnType<typeof emptyParticle>[]
  readonly data: Float32Array
  readonly holdFlow = new Float32Array(4).fill(-1)
  private cursor = 0
  private count = 0
  backgroundCount = 0
  padHalfHeight = noteHeadHeight(100, 600) / 200
  reduced = false
  enabled = true

  constructor(private readonly tilt: number, private readonly mobile: boolean) {
    this.particles = Array.from({ length: mobile ? 128 : 256 }, emptyParticle)
    this.data = new Float32Array((this.particles.length + 4 * 6) * stride)
  }

  reset() {
    for (const lane of this.lanes) Object.assign(lane, emptyLane())
    for (const particle of this.particles) particle.start = -Infinity
    this.holdFlow.fill(-1)
    this.cursor = 0
  }

  private spray(lane: number, time: number, amount: number, power: number, hue: number) {
    if (this.reduced) return
    for (let i = 0; i < amount; i++) {
      const particle = this.particles[this.cursor++ % this.particles.length]
      const stream = amount <= 3
      const thread = stream ? i === 2 : i < 3
      const star = stream ? i === 1 : i >= 3 && i < 6
      particle.lane = lane
      particle.kind = thread ? THREAD : star ? STAR : DUST
      particle.start = time + Math.random() * (thread ? 7 : 32)
      particle.life = thread ? 110 + Math.random()*50
        : star ? 180 + Math.random()*120 : 280 + Math.random()*110
      particle.x = lane - 1.5 + (Math.random()-.5)*(star ? .46 : .76)
      particle.dx = (Math.random()-.5)*(.37+.24*this.tilt)*(star ? .68 : 1)
      particle.dy = (.39+Math.random()*.92) * (thread ? .59 : 1) * (stream ? .65 : 1)
      const primary = star && !stream && i === 3
      particle.size = (primary ? .078 : star ? (stream ? .037 : .05) : .018) * (.84+Math.random()*.32)
      particle.stretch = star ? 1.3 : 1
      particle.spin = (Math.random()-.5)*1.2
      particle.hue = Math.min(1,hue*.45+Math.random()*.88)
      particle.power = power
    }
  }

  // Freeze bloom per chord. A rolling sequence must not dim the next attack
  // or suddenly brighten when the oldest hit falls out of a time window.
  private startBurst(lane: number, time: number) {
    const state = this.lanes[lane]
    state.burst = time
    let chord = time
    for (const other of this.lanes) {
      if (other !== state && time - other.chord <= 20) chord = Math.min(chord, other.chord)
    }
    state.chord = chord
    let size = 0
    for (const other of this.lanes) if (other.chord === chord) size++
    for (const other of this.lanes) if (other.chord === chord) other.gain = 1 - .05*(size-1)
  }

  hit(lane: number, hold: boolean, good = false, time = performance.now()) {
    if (!this.enabled) return
    const state = this.lanes[lane]
    // Retain the previous trail on fast repeats but let the new attack dominate.
    if (time - state.burst < 390) {
      for (const particle of this.particles) {
        if (particle.lane === lane && particle.start + particle.life > time) particle.power *= .54
      }
    }
    this.startBurst(lane, time)
    state.power = (good ? .7 : 1) * (hold ? .84 : 1)
    state.hue = hold ? .88 : .12
    const amount = this.mobile ? (hold ? 10 : 14) : (hold ? 18 : 26)
    this.spray(lane, time, amount, state.power, state.hue)
  }

  sustain(mask: number, time = performance.now()) {
    for (let i = 0; i < 4; i++) {
      const state = this.lanes[i]
      const held = Boolean(mask & (1 << i))
      if (held && !state.held) {
        state.next = time
        state.thread = true
        state.tick = -Infinity
      }
      if (!held) this.holdFlow[i] = -1
      state.held = held
    }
  }

  releaseKey(lane: number, time = performance.now()) {
    this.lanes[lane].released = time
  }

  approachTick(lane: number, remainingMs: number) {
    this.holdFlow[lane] = this.enabled && !this.reduced && remainingMs >= 0 && remainingMs <= 155
      ? remainingMs / 155 : -1
  }

  pulse(lane: number, time = performance.now()) {
    if (!this.enabled || this.reduced) return
    const state = this.lanes[lane]
    if (time - state.tick > 65) {
      this.spray(lane,time,3,.78,.88)
    }
    state.tick = time
  }

  finish(lane: number, time = performance.now()) {
    if (!this.enabled) return
    const state = this.lanes[lane]
    state.held = false
    this.holdFlow[lane] = -1
    // A simultaneous following tap owns the brighter attack.
    if (time - state.burst < 16 && state.hue < .5) return
    this.startBurst(lane, time)
    state.power = .61
    state.hue = .72
    this.spray(lane, time, 13, .8, .72)
  }

  private quad(x: number, y: number, w: number, h: number, type: number, power: number, hue: number, spin = 0) {
    if (power < .008) return
    let at = this.count++ * stride
    const a = this.data
    a[at++] = x
    a[at++] = y
    a[at++] = w
    a[at++] = h
    a[at++] = type
    a[at++] = power
    a[at++] = hue
    a[at] = spin
  }

  build(time: number, laneHeightRatio: number, pressedMask = 0) {
    this.count = 0
    const lift = Math.min(.82, .205/laneHeightRatio)
    const pad = this.padHalfHeight
    const spread = this.tilt * Math.min(.18, laneHeightRatio * .6)
    const beamHeight = Math.min(.245/laneHeightRatio, .88+.12*this.tilt)
    const trackHeight = 1 / laneHeightRatio
    // Keep the lane wash and tall light behind the incoming notes.
    if (!this.reduced) for (let i = 0; i < 4; i++) {
      const state = this.lanes[i]
      const x = i-1.5
      const held = state.held && this.enabled
      const down = Boolean(pressedMask & (1 << i)) || held
      const fade = Math.max(0, 1 - Math.max(0, time-state.released)/110)
      if (down || fade > 0) {
        this.quad(x,(JUDGMENT_LINE_Y-.5)*trackHeight,.5,trackHeight*.5,-2,
          .46*(down ? 1 : fade*fade),Math.abs(x) > 1 ? .92 : .08)
      }
      const age = Math.max(0,time-state.burst)
      if (!this.enabled || (!held && age >= 235)) continue
      const rise = Math.min(1,age/42)
      const attack = state.power * (.48+.52*rise) * Math.min(1,Math.max(0,(235-age)/130))
      const height = beamHeight*(held ? .78 : .38+.62*rise)
      this.quad(x,(height+pad)/2,.5,(height-pad)/2,1,
        Math.max(held ? .72 : 0,attack*state.gain),held ? .94 : state.hue,spread)
    }
    this.backgroundCount = this.count
    // Draw the entire projected cell, contact and fine sparks over hold stems.
    for (let i = 0; i < 4; i++) {
      const state = this.lanes[i]
      const x = i-1.5
      const age = Math.max(0,time-state.burst)
      const held = state.held && this.enabled
      if (this.reduced) {
        if ((pressedMask & (1 << i)) || held || (this.enabled && age < 85)) {
          this.quad(x,0,.5,pad,-1,.55,Math.abs(x) > 1 ? .92 : .08)
        }
        continue
      }
      if (!this.enabled || (!held && age > 310)) continue
      const pulse = Math.max(0,1-Math.max(0,time-state.tick)/95)
      const steady = held ? .76 + .19*pulse : 0
      const hue = held ? .94 : state.hue
      const flash = state.power * Math.min(1,Math.max(0,(60-age)/42))
      const glow = state.power * Math.min(1,Math.max(0,(310-age)/235))
      this.quad(x,0,.5,pad,-1,Math.max(steady,glow),hue)
      this.quad(x,0,.57,pad*2.1,.25,Math.max(steady*.55,glow*.44*state.gain),.82)
      this.quad(x,0,.48,pad*1.24,0,flash*1.18,hue)
      if (held) {
        // Only a short foot of the beam crosses the held stem.
        const foot = (beamHeight*.46-pad)/2
        this.quad(x,pad+foot,.5,foot,1,.29+.12*pulse,hue,spread)
        if (time >= state.next) {
          this.spray(i,time,state.thread ? 3 : 2,.84,.9)
          state.thread = !state.thread
          state.next = time+72+Math.random()*10
        }
      }
    }
    if (this.enabled && !this.reduced) for (const s of this.particles) {
      const t = (time-s.start)/s.life
      if (!(t >= 0 && t < 1)) continue
      const distance = t*(2-t)
      const fade = Math.min(1,(1-t)*2.6)
      if (s.kind === THREAD) {
        const rise = s.dy*lift
        this.quad(s.x, s.dx+s.x*spread*rise, s.spin*.38, rise, THREAD, s.power*fade, s.hue, t)
        continue
      }
      const star = s.kind === STAR
      const phase = (t - (.43 + s.spin*.23)) / .2
      const flare = star ? Math.exp(-phase*phase) : 0
      const size = s.size*(star ? .32+.86*flare : 1-.48*t)
      const y = s.dy*distance*lift
      const drift = s.spin*.09*Math.sin(t*Math.PI)
      const brightness = star ? .48+.68*flare : .88
      this.quad(s.x*(1+y*spread)+s.dx*distance+drift,y,size,size*s.stretch,s.kind,
        s.power*brightness*fade,s.hue,flare)
    }
    return this.count
  }
}
