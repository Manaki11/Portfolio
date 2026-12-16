import { DataTexture, FloatType, NearestFilter, RGBAFormat } from 'three'

// Displacement field of the cursor's breath, in screen pixels.
// A coarse grid of cells covers the screen; each cell is a small mass on a very soft spring, with a
// velocity and friction. The cursor only ever accelerates the cells (never sets their position), so
// every particle sampling the field moves continuously: no timer, no threshold, no reset.
// That acceleration is scaled by the cursor's smoothed speed, so a resting cursor lets the text gather back.
// Two layers run side by side: a quick one and a slower, floatier one. Each particle blends them by
// its own inertia.

const CELL = 10 // px
const REACH = 120 // px, reach of the breath (gaussian radius)
const NOISE_AMP = 0.24 // how much the moving sine field bends that reach
const TARGET = 46 // px, how far the breath pushes the cells at its centre
const GRIP = 90 // 1/s², how firmly the breath drives the cells towards that offset
const WAVE_SPEED = 520 // px/s
const WAVE_AMP = 70
const WAVE_GAIN = 18 // click wave, as an acceleration
const STEP = 1 / 60
// The breath only blows while the cursor moves: its grip follows the cursor's smoothed speed
const SPEED_REF = 150 // px/s, speed at which the breath reaches about two thirds of its grip
const SPEED_RISE = 0.08 // s, smoothing while the cursor speeds up
const SPEED_FALL = 0.25 // s, smoothing while it slows down, so a stop fades the breath out gently

// Very soft spring back home (1/s²) and friction per 1/60 s frame (0.92 and 0.95)
const LAYERS = [
  { k: 7, c: -Math.log(0.92) * 60 },
  { k: 4.5, c: -Math.log(0.95) * 60 },
]

const reachNoise = (sx: number, sy: number, cx: number, cy: number, a: number, t: number) => {
  const ph = cx * 0.013 + cy * 0.007
  const n =
    0.5 * Math.sin(3 * a + t * 0.45 + ph) +
    0.3 * Math.sin(5 * a - t * 0.65 + ph * 1.7) +
    0.2 * Math.sin(2 * a + t * 0.3 - ph) +
    0.45 * Math.sin(sx * 0.021 + t * 0.4) * Math.cos(sy * 0.017 - t * 0.3) +
    0.25 * Math.sin((sx + sy) * 0.013 + t * 0.55)
  return 1 + NOISE_AMP * n
}

export class Field {
  readonly cell = CELL
  gw = 1
  gh = 1
  /** per cell: quick layer x, y, slow layer x, y (px, screen y down) */
  pos = new Float32Array(4)
  private vel = new Float32Array(4)
  tex = new DataTexture(this.pos, 1, 1, RGBAFormat, FloatType)
  private box: [number, number, number, number] | null = null // cells still moving
  cursor = { x: 0, y: 0, on: false }
  private waves: { x: number; y: number; born: number }[] = []
  // Clock of the irregular outline: it only runs while the cursor moves, so a resting cursor holds a still shape
  private shapeT = 0
  /** smoothed cursor speed, px/s */
  mouseSpeed = 0
  private last = { x: 0, y: 0, on: false }

  resize(W: number, H: number) {
    this.gw = Math.ceil(W / CELL) + 1
    this.gh = Math.ceil(H / CELL) + 1
    this.pos = new Float32Array(this.gw * this.gh * 4)
    this.vel = new Float32Array(this.gw * this.gh * 4)
    this.tex.dispose()
    this.tex = new DataTexture(this.pos, this.gw, this.gh, RGBAFormat, FloatType)
    this.tex.magFilter = NearestFilter
    this.tex.minFilter = NearestFilter
    this.tex.generateMipmaps = false
    this.tex.needsUpdate = true
    this.box = null
  }

  wave(x: number, y: number, now: number) {
    this.waves.push({ x, y, born: now })
    if (this.waves.length > 4) this.waves.shift()
  }

  /** Advances the springs; returns true while anything is still moving or the cursor is over the page */
  step(dt: number, now: number) {
    const moved = this.cursor.on && this.last.on ? Math.hypot(this.cursor.x - this.last.x, this.cursor.y - this.last.y) : 0
    this.shapeT += moved * 0.004
    const raw = dt > 0 ? moved / dt : 0
    const tau = raw > this.mouseSpeed ? SPEED_RISE : SPEED_FALL
    this.mouseSpeed += (raw - this.mouseSpeed) * (1 - Math.exp(-dt / tau))
    if (!this.cursor.on && this.mouseSpeed < 0.5) this.mouseSpeed = 0
    // 0 at rest, rising smoothly towards 1 with speed: a resting cursor lets the springs bring everything home
    const drive = 1 - Math.exp(-this.mouseSpeed / SPEED_REF)
    this.last.x = this.cursor.x
    this.last.y = this.cursor.y
    this.last.on = this.cursor.on
    const time = this.shapeT
    this.waves = this.waves.filter((w) => now - w.born < 2.4)
    const { gw, gh, pos, vel, cursor } = this
    // Cells to visit: those still moving, the cursor's reach, the whole screen while a wave runs
    let x0 = Infinity
    let y0 = Infinity
    let x1 = -Infinity
    let y1 = -Infinity
    if (this.box) [x0, y0, x1, y1] = this.box
    const cut = REACH * (1 + NOISE_AMP * 1.7) * 2.2
    if (cursor.on) {
      x0 = Math.min(x0, Math.floor((cursor.x - cut) / CELL))
      y0 = Math.min(y0, Math.floor((cursor.y - cut) / CELL))
      x1 = Math.max(x1, Math.ceil((cursor.x + cut) / CELL))
      y1 = Math.max(y1, Math.ceil((cursor.y + cut) / CELL))
    }
    if (this.waves.length) {
      x0 = 0
      y0 = 0
      x1 = gw - 1
      y1 = gh - 1
    }
    x0 = Math.max(0, x0)
    y0 = Math.max(0, y0)
    x1 = Math.min(gw - 1, x1)
    y1 = Math.min(gh - 1, y1)
    if (x0 > x1 || y0 > y1) {
      this.box = null
      return false
    }

    const n = Math.max(1, Math.ceil(dt / STEP - 0.01))
    const h = dt / n
    const waves = this.waves.map((w) => {
      const age = now - w.born
      return { x: w.x, y: w.y, r: WAVE_SPEED * age + 20, a: WAVE_AMP * Math.exp(-age * 1.9) * WAVE_GAIN }
    })
    let nx0 = Infinity
    let ny0 = Infinity
    let nx1 = -Infinity
    let ny1 = -Infinity
    for (let j = y0; j <= y1; j++) {
      for (let i = x0; i <= x1; i++) {
        const sx = i * CELL
        const sy = j * CELL
        // Breath: an outward offset the cell is drawn towards, weighted by the (irregular) gaussian reach
        let w = 0
        let tx = 0
        let ty = 0
        if (cursor.on) {
          const vx = sx - cursor.x
          const vy = sy - cursor.y
          const d = Math.hypot(vx, vy)
          if (d < cut) {
            const a = d > 0.5 ? Math.atan2(vy, vx) : 0
            const R = REACH * reachNoise(sx, sy, cursor.x, cursor.y, a, time)
            w = Math.exp(-(d * d) / (R * R))
            const dx = d > 0.5 ? vx / d : Math.cos(i * 12.9898 + j * 78.233)
            const dy = d > 0.5 ? vy / d : Math.sin(i * 12.9898 + j * 78.233)
            tx = dx * TARGET * w
            ty = dy * TARGET * w
          }
        }
        // Click waves: a ring of outward acceleration
        let wx = 0
        let wy = 0
        for (const wv of waves) {
          const vx = sx - wv.x
          const vy = sy - wv.y
          const d = Math.hypot(vx, vy) || 1
          const ring = Math.exp(-(((d - wv.r) / 70) ** 2)) + (d < wv.r ? 0.45 * Math.exp(-(wv.r - d) / 180) : 0)
          wx += (vx / d) * ring * wv.a
          wy += (vy / d) * ring * wv.a
        }
        const g = GRIP * w * drive
        const gd = 1.8 * Math.sqrt(g) // extra damping while driven, so a resting cursor holds the cells still
        const o = (j * gw + i) * 4
        let moving = false
        for (let L = 0; L < 2; L++) {
          const { k, c } = LAYERS[L]
          const damp = Math.exp(-(c + gd) * h)
          let px = pos[o + L * 2]
          let py = pos[o + L * 2 + 1]
          let qx = vel[o + L * 2]
          let qy = vel[o + L * 2 + 1]
          for (let s = 0; s < n; s++) {
            qx = (qx + (g * (tx - px) - k * px + wx) * h) * damp
            qy = (qy + (g * (ty - py) - k * py + wy) * h) * damp
            px += qx * h
            py += qy * h
          }
          if (Math.abs(px) + Math.abs(py) < 0.01 && Math.abs(qx) + Math.abs(qy) < 0.02 && g < 1e-4) {
            px = py = qx = qy = 0 // settled home (below a hundredth of a pixel)
          } else moving = true
          pos[o + L * 2] = px
          pos[o + L * 2 + 1] = py
          vel[o + L * 2] = qx
          vel[o + L * 2 + 1] = qy
        }
        if (moving) {
          if (i < nx0) nx0 = i
          if (i > nx1) nx1 = i
          if (j < ny0) ny0 = j
          if (j > ny1) ny1 = j
        }
      }
    }
    this.box = nx0 <= nx1 ? [nx0, ny0, nx1, ny1] : null
    this.tex.needsUpdate = true
    return this.box !== null || cursor.on
  }

  /** Bilinear sample of both layers at a screen point (same as the shader) */
  sample(sx: number, sy: number): [number, number, number, number] {
    const gx = Math.min(this.gw - 1, Math.max(0, sx / CELL))
    const gy = Math.min(this.gh - 1, Math.max(0, sy / CELL))
    const i0 = Math.floor(gx)
    const j0 = Math.floor(gy)
    const i1 = Math.min(this.gw - 1, i0 + 1)
    const j1 = Math.min(this.gh - 1, j0 + 1)
    const fx = gx - i0
    const fy = gy - j0
    const p = this.pos
    const out: [number, number, number, number] = [0, 0, 0, 0]
    for (let c = 0; c < 4; c++) {
      const a = p[(j0 * this.gw + i0) * 4 + c]
      const b = p[(j0 * this.gw + i1) * 4 + c]
      const d = p[(j1 * this.gw + i0) * 4 + c]
      const e = p[(j1 * this.gw + i1) * 4 + c]
      out[c] = (a + (b - a) * fx) * (1 - fy) + (d + (e - d) * fx) * fy
    }
    return out
  }
}

/** GLSL twin of Field.sample, plus the per-particle character of the breath */
export const FIELD_GLSL = /* glsl */ `
uniform sampler2D uField;
uniform vec2 uGrid;
uniform vec2 uRes;
vec4 fieldAt(vec2 sp) {
  vec2 g = clamp(sp / ${CELL.toFixed(1)}, vec2(0.0), uGrid - 1.0);
  vec2 i0 = floor(g);
  vec2 f = g - i0;
  vec2 i1 = min(i0 + 1.0, uGrid - 1.0);
  vec4 a = texture2D(uField, (i0 + 0.5) / uGrid);
  vec4 b = texture2D(uField, (vec2(i1.x, i0.y) + 0.5) / uGrid);
  vec4 c = texture2D(uField, (vec2(i0.x, i1.y) + 0.5) / uGrid);
  vec4 d = texture2D(uField, (i1 + 0.5) / uGrid);
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
// Each particle: its own sensitivity (0.4x to 1.6x), slant (about ±26°) and inertia (blend of the two layers)
vec2 blow(vec4 clip, float seed) {
  vec2 sp = vec2((clip.x / clip.w * 0.5 + 0.5) * uRes.x, (0.5 - clip.y / clip.w * 0.5) * uRes.y);
  vec4 f = fieldAt(sp);
  vec2 acc = mix(f.xy, f.zw, fract(seed * 5.13));
  float m = 0.4 + 1.2 * fract(seed * 13.7);
  float ang = (fract(seed * 7.31) - 0.5) * 0.9;
  float ca = cos(ang);
  float sa = sin(ang);
  acc = vec2(acc.x * ca - acc.y * sa, acc.x * sa + acc.y * ca) * m;
  return vec2(acc.x, -acc.y);
}
`

/** JS twin of the shader's blow() for one point (letters) */
export function blowFrom(f: [number, number, number, number], seed: number, inertia = 1): [number, number] {
  const fract = (x: number) => x - Math.floor(x)
  const t = fract(seed * 5.13) * inertia
  const ax = f[0] + (f[2] - f[0]) * t
  const ay = f[1] + (f[3] - f[1]) * t
  const m = 0.4 + 1.2 * fract(seed * 13.7)
  const ang = (fract(seed * 7.31) - 0.5) * 0.9
  const ca = Math.cos(ang)
  const sa = Math.sin(ang)
  return [(ax * ca - ay * sa) * m, (ax * sa + ay * ca) * m]
}
