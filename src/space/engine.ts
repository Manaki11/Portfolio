import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  Scene,
  ShaderMaterial,
  Vector3,
  Vector4,
  WebGLRenderer,
} from 'three'
import { CHAPTERS, END, K, P, camZ, type Item, type Win } from './timeline'
import { sampleElement, sampleImage, type Cloud } from './sample'

const MAXI = 48
const NPUSH = 24 // breath points left by the cursor (enough for a fast sweep to leave a whole wake)
const NWAVE = 4 // click shock waves
const PUSH_A = 38 // px, strongest push of the breath
const PUSH_R = 120 // px, reach of the breath
const PUSH_RELEASE = 0.75 // s, 1/omega of the critically damped return of the stars
const PUSH_RELEASE_TEXT = 0.46 // s, letters come back a little faster
const WAKE_HOLD = 0.3 // s, the stars keep drifting this long (plus up to 0.2 s each) before turning back
const WAKE_HOLD_TEXT = 0.25 // s, same for letters, a little shorter so text settles readable
const WAKE_GAIN = 0.12 // extra drift gained during the hold (momentum of the sweep)
const PUSH_HOLD = 0.9 // s, how long a resting cursor keeps blowing
const WAVE_SPEED = 520 // px/s
const WAVE_AMP = 70 // px
const NOISE_AMP = 0.24 // how much the moving sine field bends the reach of the breath
const INERTIA_MAX = 1.4 // slowest particle inertia factor (matches the GLSL)

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const fract = (x: number) => x - Math.floor(x)

export function progressAt(S: number, w: Win) {
  if (S <= w[0]) return 0
  if (S < w[1]) return (S - w[0]) / (w[1] - w[0])
  if (S <= w[2]) return 1
  if (S < w[3]) return 1 + (S - w[2]) / (w[3] - w[2])
  return 2
}

/**
 * Return of a released breath: a critically damped spring starting at rest, (1 + t/tau) e^(-t/tau).
 * Its speed starts at zero, peaks gently and fades, so there is no jolt when the stars turn back.
 */
const release = (t: number, tau: number) => (1 + t / tau) * Math.exp(-t / tau)

/** HTML opacity: fades in late in the gathering, fades out slowly through the first part of the dispersal */
const domOpacity = (p: number) => (p <= 1 ? smooth(0.62, 0.97, p) : 1 - smooth(0.04, 0.62, p - 1))

// Breath of the cursor and click waves. The same formula runs in GLSL (stars) and in JS (letters).
// uPush[i] = (x, y, seconds since born or -1 for an empty slot, seconds since released or -1 while held).
// The reach of each breath point is bent by a moving sine field (irregular, living silhouette), and every
// particle has its own reach, sensitivity (0.4x to 1.6x), inertia and slant, so no edge reads as a circle.
const BLOW_GLSL = /* glsl */ `
uniform vec4 uPush[${NPUSH}];
uniform vec4 uWave[${NWAVE}];
uniform vec2 uRes;
uniform float uTau;
uniform float uHold;
float relC(float t, float tau) { return (1.0 + t / tau) * exp(-t / tau); }
// Wake: after the cursor has passed, keep drifting a little further during the hold, then come back on the spring
float wake(float t, float tau, float hold) {
  return (1.0 + ${WAKE_GAIN.toFixed(2)} * smoothstep(0.0, hold, t)) * relC(max(0.0, t - hold), tau);
}
float reachNoise(vec2 sp, vec2 c, vec2 v, float d, float t) {
  float a = d > 0.5 ? atan(v.y, v.x) : 0.0;
  float ph = c.x * 0.013 + c.y * 0.007;
  float n = 0.5 * sin(3.0 * a + t * 0.9 + ph) + 0.3 * sin(5.0 * a - t * 1.3 + ph * 1.7) + 0.2 * sin(2.0 * a + t * 0.55 - ph);
  n += 0.45 * sin(sp.x * 0.021 + t * 0.8) * cos(sp.y * 0.017 - t * 0.6) + 0.25 * sin((sp.x + sp.y) * 0.013 + t * 1.1);
  return 1.0 + ${NOISE_AMP.toFixed(2)} * n;
}
vec2 blow(vec4 clip, float seed) {
  vec2 sp = vec2((clip.x / clip.w * 0.5 + 0.5) * uRes.x, (0.5 - clip.y / clip.w * 0.5) * uRes.y);
  vec2 acc = vec2(0.0);
  vec2 rnd = vec2(cos(seed * 40.0), sin(seed * 40.0));
  float inertia = 0.7 + 0.7 * fract(seed * 5.13);
  float reach = 0.8 + 0.45 * fract(seed * 3.17);
  float hold = uHold + 0.2 * fract(seed * 2.71);
  for (int i = 0; i < ${NPUSH}; i++) {
    vec4 p = uPush[i];
    if (p.z < 0.0) continue;
    float s = smoothstep(0.0, 0.35 * inertia, p.z) * (p.w < 0.0 ? 1.0 : wake(p.w, uTau * inertia, hold));
    if (s <= 0.001) continue;
    vec2 v = sp - p.xy;
    float d = length(v);
    vec2 dir = d > 0.5 ? v / d : rnd;
    float R = ${PUSH_R.toFixed(1)} * reach * reachNoise(sp, p.xy, v, d, uTime);
    acc += dir * s * ${PUSH_A.toFixed(1)} * exp(-(d * d) / (R * R));
  }
  float l = length(acc);
  if (l > ${(PUSH_A * 1.4).toFixed(1)}) acc *= ${(PUSH_A * 1.4).toFixed(1)} / l;
  for (int i = 0; i < ${NWAVE}; i++) {
    vec4 w = uWave[i];
    if (w.w <= 0.001) continue;
    vec2 v = sp - w.xy;
    float d = length(v);
    vec2 dir = d > 0.5 ? v / d : rnd;
    float r = ${WAVE_SPEED.toFixed(1)} * w.z + 20.0;
    float ring = exp(-pow((d - r) / 70.0, 2.0)) + 0.45 * step(d, r) * exp(-(r - d) / 180.0);
    acc += dir * ring * w.w;
  }
  float m = 0.4 + 1.2 * fract(seed * 13.7);
  float ang = (fract(seed * 7.31) - 0.5) * 0.9;
  float ca = cos(ang);
  float sa = sin(ang);
  acc = vec2(acc.x * ca - acc.y * sa, acc.x * sa + acc.y * ca) * m;
  return vec2(acc.x, -acc.y);
}
`

const STAR_VS = /* glsl */ `
uniform float uTravel, uRange, uNear, uCamZ, uP, uPR, uTime, uReveal;
uniform vec2 uSpread;
attribute vec4 aStar;
attribute float aSize;
varying float vA;
${BLOW_GLSL}
void main() {
  float dist = uNear + mod(aStar.z * uRange - uTravel, uRange);
  vec4 mv = modelViewMatrix * vec4(aStar.x * uSpread.x, aStar.y * uSpread.y, uCamZ - dist, 1.0);
  mv.xy += blow(projectionMatrix * mv, aStar.w) * (dist / uP);
  gl_Position = projectionMatrix * mv;
  float tw = 0.72 + 0.28 * sin(uTime * (0.5 + aStar.w * 1.6) + aStar.w * 40.0);
  vA = tw * uReveal * (0.35 + 0.65 * fract(aStar.w * 7.13))
     * smoothstep(uRange + uNear, uRange * 0.7, dist) * smoothstep(uNear, uNear + 500.0, dist);
  gl_PointSize = clamp(aSize * sqrt(uP / dist) * uPR, 1.0, 3.6 * uPR);
}
`

const DOT_FS = /* glsl */ `
varying float vA;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.08, d) * vA;
  if (a < 0.004) discard;
  gl_FragColor = vec4(vec3(1.0), a);
}
`

const FORM_VS = /* glsl */ `
#define MAXI ${MAXI}
uniform vec4 uState[MAXI]; // progress, alpha while formed, opacity, 1 = the cursor turns it into stars
uniform vec3 uOff[MAXI];
uniform float uP, uPR, uTime;
attribute vec3 aIn;
attribute vec3 aOut;
attribute vec4 aSeed; // delay, size, brightness, random
attribute float aItem;
attribute float aKeep;
varying float vA;
${BLOW_GLSL}
float eio(float t) { return t < 0.5 ? 4.0 * t * t * t : 1.0 - pow(-2.0 * t + 2.0, 3.0) * 0.5; }
void main() {
  vec4 st = uState[int(aItem + 0.5)];
  float p = st.x;
  if (p <= 0.001 || p >= 1.999) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vA = 0.0; return; }
  float dl = aSeed.x * 0.4;
  vec3 pos = position;
  float a;
  float formed;
  if (p < 1.0) {
    float t = eio(clamp((p - dl) / 0.6, 0.0, 1.0));
    float ang = (1.0 - t) * (aSeed.w - 0.5) * 1.4;
    vec3 o = aIn;
    o.xy = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * o.xy;
    pos += o * (1.0 - t);
    a = smoothstep(0.0, 0.25, p) * (0.3 + 0.7 * t);
    formed = smoothstep(0.6, 0.97, p);
  } else {
    // Slow, staggered dispersal: each star leaves on its own delay and accelerates gently
    float q = p - 1.0;
    float t = clamp((q - dl) / 0.6, 0.0, 1.0);
    pos += aOut * t * t;
    a = 1.0 - smoothstep(0.45, 1.0, q);
    formed = 1.0 - smoothstep(0.08, 0.75, q);
  }
  pos.xy += vec2(sin(uTime * 0.7 + aSeed.w * 30.0), cos(uTime * 0.6 + aSeed.w * 20.0)) * 1.1;
  pos += uOff[int(aItem + 0.5)];
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  float dist = max(1.0, -mv.z);
  vec2 b = blow(projectionMatrix * mv, aSeed.w);
  float keepA = max(st.y, min(aKeep, 1.0));
  if (st.w > 0.5 || aKeep > 1.5) {
    // Where the cursor blows, the solid letters hand over to their stars, which scatter a little further
    float m = smoothstep(2.0, 16.0, length(b));
    keepA = max(keepA, m);
    b *= 1.0 + 0.9 * m;
  }
  a *= mix(1.0, keepA, formed) * st.z * aSeed.z;
  mv.xy += b * (dist / uP);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(aSeed.y * uPR * sqrt(uP / dist), 0.8, 4.5 * uPR);
  vA = a;
}
`

const GLOW_VS = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`

const GLOW_FS = /* glsl */ `
varying vec2 vUv;
uniform float uI;
float streak(vec2 p, float ang, float thin, float len) {
  vec2 d = vec2(cos(ang), sin(ang));
  return exp(-abs(dot(p, vec2(-d.y, d.x))) * thin) * exp(-abs(dot(p, d)) * len);
}
void main() {
  vec2 p = (vUv - 0.5) * 2.0;
  float r = length(p);
  float core = exp(-r * r * 1400.0) + exp(-r * r * 90.0) * 0.3 + exp(-r * 6.0) * 0.1;
  float s = streak(p, 0.42, 260.0, 3.2) * 0.45 + streak(p, -1.15, 300.0, 4.5) * 0.3 + streak(p, 1.5708, 420.0, 11.0) * 0.18;
  float a = (core + s) * uI * smoothstep(1.0, 0.55, r);
  gl_FragColor = vec4(vec3(1.0), a);
}
`

export interface SpaceOptions {
  reduced: boolean
  onChapter: (index: number) => void
}

interface Letter {
  el: HTMLElement
  x: number // centre, local to the node centre
  y: number
  inX: number // where it comes from while gathering
  inY: number
  outX: number // where it drifts while dispersing
  outY: number
  delay: number
  seed: number
  last: string
  op: string
}

interface Runtime {
  item: Item
  index: number
  node?: HTMLElement
  hw: number // half size at scale 1
  hh: number
  letters: Letter[]
  last: string
}

interface Push {
  x: number
  y: number
  born: number
  released: number // 0 while held under the cursor
}

export class Space {
  private renderer: WebGLRenderer | null = null
  private scene = new Scene()
  private camera = new PerspectiveCamera(50, 1, 1, 40000)
  private starMat?: ShaderMaterial
  private formMat?: ShaderMaterial
  private glowMat?: ShaderMaterial
  private glow?: Mesh
  private form?: Points
  private runtime: Runtime[] = []
  private state = Array.from({ length: MAXI }, () => new Vector4())
  private offs = Array.from({ length: MAXI }, () => new Vector3())
  private pushU = Array.from({ length: NPUSH }, () => new Vector4())
  private waveT = Array.from({ length: NWAVE }, () => new Vector4())
  private waveU = Array.from({ length: NWAVE }, () => new Vector4())
  private pushes: Push[] = []
  private waves: { x: number; y: number; born: number }[] = []
  private res: [number, number] = [1, 1]
  private W = 1
  private H = 1
  private S = 0
  private t0 = performance.now()
  private time = 0
  private last = performance.now()
  private raf = 0
  private started = -1
  private chapter = -1
  private world: HTMLElement
  private opts: SpaceOptions

  constructor(canvas: HTMLCanvasElement, world: HTMLElement, opts: SpaceOptions) {
    this.world = world
    this.opts = opts
    try {
      this.renderer = new WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' })
      this.renderer.setClearColor(0x000000, 1)
    } catch {
      this.renderer = null // no WebGL: the HTML layer still works on its own
    }
    this.resize()
    if (this.renderer) this.buildStars()
    window.addEventListener('pointermove', this.onPointerMove, { passive: true })
    window.addEventListener('pointerdown', this.onPointerDown, { passive: true })
    document.documentElement.addEventListener('pointerleave', this.releaseAll)
    window.addEventListener('blur', this.releaseAll)
    world.addEventListener('focusin', this.onFocus)
    this.raf = requestAnimationFrame(this.frame)
  }

  destroy() {
    cancelAnimationFrame(this.raf)
    window.removeEventListener('pointermove', this.onPointerMove)
    window.removeEventListener('pointerdown', this.onPointerDown)
    document.documentElement.removeEventListener('pointerleave', this.releaseAll)
    window.removeEventListener('blur', this.releaseAll)
    this.world.removeEventListener('focusin', this.onFocus)
    this.renderer?.dispose()
  }

  resize() {
    this.W = window.innerWidth
    this.H = window.innerHeight
    this.res[0] = this.W
    this.res[1] = this.H
    this.camera.aspect = this.W / this.H
    this.camera.fov = (2 * Math.atan(this.H / 2 / P) * 180) / Math.PI
    this.camera.updateProjectionMatrix()
    const pr = Math.min(window.devicePixelRatio || 1, this.W < 720 ? 1.5 : 2)
    if (this.renderer) {
      this.renderer.setPixelRatio(pr)
      this.renderer.setSize(this.W, this.H, false)
    }
    for (const m of [this.starMat, this.formMat]) if (m) m.uniforms.uPR.value = pr
    if (this.starMat) this.starMat.uniforms.uSpread.value = [(this.W / 2) * 9.5, (this.H / 2) * 9.5]
    if (this.glow) this.placeGlow()
  }

  /** Starts the stars, the glow and the title's formation once the loader is gone */
  start() {
    this.started = performance.now()
  }

  /** Current journey position, in screens */
  get position() {
    return this.S
  }

  /** Scroll offset in px for a journey position S */
  scrollFor(S: number) {
    const max = document.documentElement.scrollHeight - window.innerHeight
    return (S / END) * max
  }

  private sharedUniforms(pr: number) {
    return {
      uP: { value: P },
      uPR: { value: pr },
      uTime: { value: 0 },
      uRes: { value: this.res },
      uPush: { value: this.pushU },
      uWave: { value: this.waveU },
      uTau: { value: PUSH_RELEASE },
      uHold: { value: WAKE_HOLD },
    }
  }

  private buildStars() {
    const n = this.W < 720 ? 3600 : 6500
    const star = new Float32Array(n * 4)
    const size = new Float32Array(n)
    for (let i = 0; i < n; i++) {
      star[i * 4] = Math.random() * 2 - 1
      star[i * 4 + 1] = Math.random() * 2 - 1
      star[i * 4 + 2] = Math.random()
      star[i * 4 + 3] = Math.random()
      size[i] = Math.random() < 0.06 ? 2.6 + Math.random() : 1.2 + Math.random() * 0.9
    }
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3))
    g.setAttribute('aStar', new BufferAttribute(star, 4))
    g.setAttribute('aSize', new BufferAttribute(size, 1))
    this.starMat = new ShaderMaterial({
      vertexShader: STAR_VS,
      fragmentShader: DOT_FS,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: AdditiveBlending,
      uniforms: {
        ...this.sharedUniforms(this.renderer!.getPixelRatio()),
        uTravel: { value: 0 },
        uRange: { value: 9000 },
        uNear: { value: 150 },
        uCamZ: { value: P },
        uReveal: { value: 0 },
        uSpread: { value: [(this.W / 2) * 9.5, (this.H / 2) * 9.5] },
      },
    })
    const pts = new Points(g, this.starMat)
    pts.frustumCulled = false
    pts.renderOrder = 1
    this.scene.add(pts)

    this.glowMat = new ShaderMaterial({
      vertexShader: GLOW_VS,
      fragmentShader: GLOW_FS,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: AdditiveBlending,
      uniforms: { uI: { value: 0 } },
    })
    this.glow = new Mesh(new PlaneGeometry(1, 1), this.glowMat)
    this.glow.frustumCulled = false
    this.glow.renderOrder = 0
    this.placeGlow()
    this.scene.add(this.glow)
  }

  private placeGlow() {
    // At the end of the journey the glow sits 2.4 P ahead, a soft halo; at the start it is a small point
    const d = 2.4 * P
    this.glow!.position.set(0, this.H * 0.04, camZ(END) - d)
    const s = (d / P) * Math.max(this.W, this.H) * 1.15
    this.glow!.scale.set(s, s, 1)
  }

  /** Samples every element and character into one particle geometry, and measures every letter */
  setItems(items: Item[], nodes: Map<string, HTMLElement>, images: Map<string, HTMLImageElement>) {
    const mobile = this.W < 720
    const f = mobile ? 0.6 : 1
    const budget = (id: string) => {
      if (id === 'title') return 15000 / f // must stay readable: same density on mobile
      if (id === 'tools') return 4200 / f // small and detailed: same density on mobile
      if (id === 'about') return 7000
      if (id === 'contact') return 6000
      if (id.startsWith('long-')) return 3000 // ~1.38x the area of the old cards: same density
      if (id.startsWith('short-')) return 1500
      if (id.startsWith('channel-')) return 800
      if (id.startsWith('label-')) return 6000 / f // drawn only in stars: same density on mobile
      return 26000
    }

    // Lay every node out at scale 1 to measure it
    for (const item of items) {
      const node = nodes.get(item.id)
      if (node) node.style.transform = 'translate(-50%, -50%)'
    }
    const clouds: { item: Item; cloud: Cloud; index: number }[] = []
    this.runtime = []
    items.slice(0, MAXI).forEach((item, index) => {
      const node = nodes.get(item.id)
      const rt: Runtime = { item, index, node, hw: 0, hh: 0, letters: [], last: '' }
      if (node) {
        // Nearer elements paint over farther ones (the CSS layer has no depth buffer)
        node.style.zIndex = String(30000 + Math.round(item.z))
        rt.hw = node.offsetWidth / 2
        rt.hh = node.offsetHeight / 2
        rt.letters = this.measureLetters(node)
      }
      this.runtime.push(rt)
      if (!this.renderer) return
      let cloud: Cloud | null = null
      if (item.kind === 'dom' && node) cloud = sampleElement(node, budget(item.id) * f)
      if (item.kind === 'char' && item.src) {
        const img = images.get(item.src)
        if (img) cloud = sampleImage(img, item.height!, budget(item.id) * f, item.look)
      }
      if (cloud && cloud.count) clouds.push({ item, cloud, index })
    })
    if (!this.renderer) return

    const total = clouds.reduce((n, c) => n + c.cloud.count, 0)
    const pos = new Float32Array(total * 3)
    const aIn = new Float32Array(total * 3)
    const aOut = new Float32Array(total * 3)
    const seed = new Float32Array(total * 4)
    const idx = new Float32Array(total)
    const keep = new Float32Array(total)
    let o = 0
    for (const { item, cloud, index } of clouds) {
      const isChar = item.kind === 'char'
      const spreadXY = isChar ? item.height! * 0.9 : Math.max(this.W, 600) * 0.55
      for (let k = 0; k < cloud.count; k++, o++) {
        const lx = cloud.pos[k * 3]
        const ly = cloud.pos[k * 3 + 1]
        pos[o * 3] = item.x + lx
        pos[o * 3 + 1] = -(item.y + ly)
        pos[o * 3 + 2] = item.z + cloud.pos[k * 3 + 2]
        // Gathering: from a scattered cloud of stars around the shape
        let u, v, w
        do {
          u = Math.random() * 2 - 1
          v = Math.random() * 2 - 1
          w = Math.random() * 2 - 1
        } while (u * u + v * v + w * w > 1)
        aIn[o * 3] = u * spreadXY
        aIn[o * 3 + 1] = v * spreadXY * 0.7
        aIn[o * 3 + 2] = w * 700 - 300
        // Dispersal: outwards and towards the camera, so the stars drift past
        const len = Math.hypot(lx, ly) || 1
        const out = 120 + Math.random() * 520
        aOut[o * 3] = (lx / len) * out + (Math.random() - 0.5) * 300
        aOut[o * 3 + 1] = -(ly / len) * out + (Math.random() - 0.5) * 300
        aOut[o * 3 + 2] = 200 + Math.random() * 800
        seed[o * 4] = Math.random()
        seed[o * 4 + 1] = isChar
          ? 1.0 + Math.random() * 0.8
          : (item.stars || cloud.keep[k] > 1.5
              ? 1.6 + Math.random() * 0.9
              : cloud.keep[k] > 0.99
                ? 1.0 + Math.random() * 1.1
                : 1.3 + Math.random() * 0.8) * cloud.size[k]
        seed[o * 4 + 2] = cloud.bright[k]
        seed[o * 4 + 3] = Math.random()
        idx[o] = index
        keep[o] = cloud.keep[k]
      }
    }

    if (this.form) {
      this.scene.remove(this.form)
      this.form.geometry.dispose()
    }
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(pos, 3))
    g.setAttribute('aIn', new BufferAttribute(aIn, 3))
    g.setAttribute('aOut', new BufferAttribute(aOut, 3))
    g.setAttribute('aSeed', new BufferAttribute(seed, 4))
    g.setAttribute('aItem', new BufferAttribute(idx, 1))
    g.setAttribute('aKeep', new BufferAttribute(keep, 1))
    if (!this.formMat) {
      this.formMat = new ShaderMaterial({
        vertexShader: FORM_VS,
        fragmentShader: DOT_FS,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        blending: AdditiveBlending,
        uniforms: {
          ...this.sharedUniforms(this.renderer.getPixelRatio()),
          uState: { value: this.state },
          uOff: { value: this.offs },
        },
      })
    }
    this.form = new Points(g, this.formMat)
    this.form.frustumCulled = false
    this.form.renderOrder = 2
    this.scene.add(this.form)
  }

  private measureLetters(node: HTMLElement): Letter[] {
    const spans = [...node.querySelectorAll<HTMLElement>('.c')]
    for (const el of spans) el.style.transform = ''
    const box = node.getBoundingClientRect()
    const cx = box.left + box.width / 2
    const cy = box.top + box.height / 2
    return spans.map((el) => {
      const r = el.getBoundingClientRect()
      const x = r.left + r.width / 2 - cx
      const y = r.top + r.height / 2 - cy
      const a = Math.random() * Math.PI * 2
      const m = 40 + Math.random() * 110
      const len = Math.hypot(x, y) || 1
      const o = 30 + Math.random() * 110
      return {
        el,
        x,
        y,
        inX: Math.cos(a) * m,
        inY: Math.sin(a) * m,
        outX: (x / len) * o + (Math.random() - 0.5) * 90,
        outY: (y / len) * o + (Math.random() - 0.5) * 90 - 20,
        delay: Math.random(),
        seed: Math.random(),
        last: '',
        op: '1.00',
      }
    })
  }

  // --- Cursor breath and click waves -------------------------------------------------------------

  private onPointerMove = (e: PointerEvent) => {
    if (this.opts.reduced || e.pointerType === 'touch') return
    const now = performance.now() / 1000
    const held = this.pushes.find((p) => p.released === 0)
    if (held && Math.hypot(e.clientX - held.x, e.clientY - held.y) < 16) return
    if (held) held.released = now
    this.pushes.push({ x: e.clientX, y: e.clientY, born: now, released: 0 })
    if (this.pushes.length > NPUSH) {
      // Full: merge the two closest neighbouring points of the trail instead of dropping one (no jolt in the wake)
      let best = 0
      let bd = Infinity
      for (let i = 0; i < this.pushes.length - 2; i++) {
        const a = this.pushes[i]
        const b = this.pushes[i + 1]
        const d = Math.hypot(a.x - b.x, a.y - b.y)
        if (d < bd) {
          bd = d
          best = i
        }
      }
      this.pushes.splice(best, 1)
    }
  }

  private onPointerDown = (e: PointerEvent) => {
    if (this.opts.reduced) return
    this.waves.push({ x: e.clientX, y: e.clientY, born: performance.now() / 1000 })
    if (this.waves.length > NWAVE) this.waves.shift()
  }

  private releaseAll = () => {
    const now = performance.now() / 1000
    for (const p of this.pushes) if (!p.released) p.released = now
  }

  /** Updates the breath uniforms; returns true while something is still moving */
  private updateBlow(now: number) {
    // A cursor at rest stops blowing after a moment, so text under it settles back and stays readable
    for (const p of this.pushes) if (!p.released && now - p.born > PUSH_HOLD) p.released = now
    this.pushes = this.pushes.filter((p) => !p.released || now - p.released < WAKE_HOLD + 0.2 + PUSH_RELEASE * INERTIA_MAX * 10)
    this.waves = this.waves.filter((w) => now - w.born < 2.4)
    let active = false
    for (let i = 0; i < NPUSH; i++) {
      const p = this.pushes[i]
      if (!p) {
        this.pushU[i].set(0, 0, -1, -1)
        continue
      }
      this.pushU[i].set(p.x, p.y, now - p.born, p.released ? now - p.released : -1)
      // Still moving while the slowest particle has not settled back
      if (!p.released || release(Math.max(0, now - p.released - WAKE_HOLD - 0.2), PUSH_RELEASE * INERTIA_MAX) > 0.01) active = true
    }
    for (let i = 0; i < NWAVE; i++) {
      const w = this.waves[i]
      if (!w) {
        this.waveU[i].set(0, 0, 0, 0)
        this.waveT[i].set(0, 0, 0, 0)
        continue
      }
      const age = now - w.born
      this.waveU[i].set(w.x, w.y, age, WAVE_AMP * Math.exp(-age * 1.9))
      this.waveT[i].set(w.x, w.y, age, WAVE_AMP * Math.exp(-age * 2.6))
      active = true
    }
    return active
  }

  /** Same displacement as the shader, for one point of the screen (letters return with their own pace) */
  private blowAt(sx: number, sy: number, seed: number, slow = false): [number, number] {
    const tau = slow ? PUSH_RELEASE : PUSH_RELEASE_TEXT
    const hold = (slow ? WAKE_HOLD : WAKE_HOLD_TEXT) + 0.2 * fract(seed * 2.71)
    const waves = slow ? this.waveU : this.waveT
    const t = this.time
    let ax = 0
    let ay = 0
    const rx = Math.cos(seed * 40)
    const ry = Math.sin(seed * 40)
    const inertia = 0.7 + 0.7 * fract(seed * 5.13)
    const reach = 0.8 + 0.45 * fract(seed * 3.17)
    for (const p of this.pushU) {
      if (p.z < 0) continue
      const s = smooth(0, 0.35 * inertia, p.z) * (p.w < 0 ? 1 : (1 + WAKE_GAIN * smooth(0, hold, p.w)) * release(Math.max(0, p.w - hold), tau * inertia))
      if (s <= 0.001) continue
      const vx = sx - p.x
      const vy = sy - p.y
      const d = Math.hypot(vx, vy)
      const a = d > 0.5 ? Math.atan2(vy, vx) : 0
      const ph = p.x * 0.013 + p.y * 0.007
      const n =
        0.5 * Math.sin(3 * a + t * 0.9 + ph) +
        0.3 * Math.sin(5 * a - t * 1.3 + ph * 1.7) +
        0.2 * Math.sin(2 * a + t * 0.55 - ph) +
        0.45 * Math.sin(sx * 0.021 + t * 0.8) * Math.cos(sy * 0.017 - t * 0.6) +
        0.25 * Math.sin((sx + sy) * 0.013 + t * 1.1)
      const R = PUSH_R * reach * (1 + NOISE_AMP * n)
      const k = s * PUSH_A * Math.exp(-(d * d) / (R * R))
      ax += (d > 0.5 ? vx / d : rx) * k
      ay += (d > 0.5 ? vy / d : ry) * k
    }
    const l = Math.hypot(ax, ay)
    if (l > PUSH_A * 1.4) {
      ax *= (PUSH_A * 1.4) / l
      ay *= (PUSH_A * 1.4) / l
    }
    for (const w of waves) {
      if (w.w <= 0.001) continue
      const vx = sx - w.x
      const vy = sy - w.y
      const d = Math.hypot(vx, vy)
      const r = WAVE_SPEED * w.z + 20
      const ring = Math.exp(-(((d - r) / 70) ** 2)) + (d < r ? 0.45 * Math.exp(-(r - d) / 180) : 0)
      ax += (d > 0.5 ? vx / d : rx) * ring * w.w
      ay += (d > 0.5 ? vy / d : ry) * ring * w.w
    }
    const m = 0.4 + 1.2 * fract(seed * 13.7)
    const ang = (fract(seed * 7.31) - 0.5) * 0.9
    const ca = Math.cos(ang)
    const sa = Math.sin(ang)
    return [(ax * ca - ay * sa) * m, (ax * sa + ay * ca) * m]
  }

  // --- Navigation ----------------------------------------------------------------------------------

  private onFocus = (e: FocusEvent) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-item]')
    const r = el && this.runtime.find((x) => x.item.id === el.dataset.item)
    if (!r) return
    if (Math.abs(progressAt(this.S, r.item.win) - 1) < 0.05) return
    window.scrollTo({ top: this.scrollFor(r.item.focusAt), behavior: 'auto' })
    if (this.opts.reduced) this.S = r.item.focusAt
  }

  private targetS() {
    const max = document.documentElement.scrollHeight - window.innerHeight
    return max > 0 ? (window.scrollY / max) * END : 0
  }

  // --- Frame ---------------------------------------------------------------------------------------

  private frame = (nowMs: number) => {
    this.raf = requestAnimationFrame(this.frame)
    const dt = Math.min(0.1, (nowMs - this.last) / 1000)
    this.last = nowMs
    const now = nowMs / 1000
    const time = (nowMs - this.t0) / 1000
    this.time = time
    const target = this.targetS()
    this.S = this.opts.reduced ? target : this.S + (target - this.S) * (1 - Math.exp(-dt * 4.2))
    if (Math.abs(target - this.S) < 0.0005) this.S = target
    const S = this.S
    const since = this.started < 0 ? -1 : (nowMs - this.started) / 1000
    const reveal = since < 0 ? 0 : this.opts.reduced ? 1 : smooth(0, 1.6, since)
    const intro = since < 0 ? 0 : this.opts.reduced ? 1 : Math.min(1, Math.max(0, (since - 0.5) / 2.2))
    const blowing = this.updateBlow(now)
    const cz = camZ(S)

    for (const r of this.runtime) {
      const { item, index, node } = r
      let p = progressAt(S, item.win)
      if ((item.id === 'title' || item.id === 'tools') && S < item.win[2] + 0.02) p = Math.min(p, intro)
      if (since < 0) p = 0
      let zOff = 0
      if (item.follow) {
        const t = Math.min(1, Math.max(0, (S - item.win[0]) / (item.win[3] - item.win[0])))
        zOff = cz - (item.follow[0] + (item.follow[1] - item.follow[0]) * t)
      }
      const depth = cz - item.z
      const scale = P / Math.max(1, depth)
      // Start dispersing before the element reaches the edges of the screen
      // (measured against how far the element already reaches at its nominal size, so wide panels are not cut short)
      if (node && p >= 0.95 && depth > 0 && item.win[2] < 99) {
        const reach = (k: number) =>
          Math.max(((Math.abs(item.x) + r.hw) * k) / (this.W / 2), ((Math.abs(item.y) + r.hh) * k) / (this.H / 2))
        const from = Math.max(0.78, reach(1) + 0.06)
        const edge = 1 + Math.min(1, Math.max(0, (reach(scale) - from) / 0.42))
        if (edge > 1) p = Math.max(p, edge)
      }
      if (index < MAXI) {
        this.state[index].set(p, item.keep, item.opacity, item.stars ? 1 : 0)
        this.offs[index].set(0, 0, zOff)
      }
      if (!node) continue
      const tz = P - depth
      let op = domOpacity(p)
      if (node.dataset.ghost !== undefined || tz > P * 0.85) op = 0
      const key = op === 0 ? 'off' : `${tz.toFixed(1)}|${op.toFixed(3)}`
      if (key !== r.last) {
        r.last = key
        if (op === 0) {
          node.style.opacity = '0'
          node.style.pointerEvents = 'none'
          node.style.transform = `translate3d(${item.x}px, ${item.y}px, -30000px) translate(-50%, -50%)`
        } else {
          node.style.opacity = op.toFixed(3)
          node.style.pointerEvents = op > 0.5 ? 'auto' : 'none'
          node.style.transform = `translate3d(${item.x}px, ${item.y}px, ${tz.toFixed(1)}px) translate(-50%, -50%)`
        }
      }
      if (op > 0 && !this.opts.reduced) this.moveLetters(r, p, scale, blowing)
    }

    let ch = 0
    CHAPTERS.forEach((c, i) => {
      if (S >= c.at - 0.9) ch = i
    })
    if (ch !== this.chapter) {
      this.chapter = ch
      this.opts.onChapter(ch)
    }

    if (!this.renderer) return
    this.camera.position.set(0, 0, cz)
    for (const m of [this.starMat, this.formMat]) if (m) m.uniforms.uTime.value = time
    if (this.starMat) {
      this.starMat.uniforms.uTravel.value = S * K
      this.starMat.uniforms.uCamZ.value = cz
      this.starMat.uniforms.uReveal.value = reveal
    }
    if (this.glowMat) this.glowMat.uniforms.uI.value = reveal * (0.42 + 0.16 * Math.min(1, S / END))
    this.renderer.render(this.scene, this.camera)
  }

  /** Letters gather from scattered positions, drift apart while dispersing, and flee the cursor's breath */
  private moveLetters(r: Runtime, p: number, scale: number, blowing: boolean) {
    const gather = p < 1 ? 1 - smooth(0.55, 1, p) : 0
    const q = p > 1 ? p - 1 : 0
    if (!gather && !q && !blowing && !r.letters.some((l) => l.last || l.op !== '1.00')) return
    const cx = this.W / 2 + r.item.x * scale
    const cy = this.H / 2 + r.item.y * scale
    for (const l of r.letters) {
      let ox = l.inX * gather * gather
      let oy = l.inY * gather * gather
      if (q) {
        const t = smooth(l.delay * 0.35, l.delay * 0.35 + 0.65, q)
        ox += l.outX * t * t
        oy += l.outY * t * t
      }
      if (blowing && r.item.stars) {
        // This text turns into stars under the cursor: the letter fades while its stars scatter (same timing)
        const [bx, by] = this.blowAt(cx + l.x * scale, cy + l.y * scale, l.seed, true)
        const op = (1 - smooth(2, 16, Math.hypot(bx, by))).toFixed(2)
        if (op !== l.op) {
          l.op = op
          l.el.style.opacity = op === '1.00' ? '' : op
        }
      } else if (l.op !== '1.00') {
        l.op = '1.00'
        l.el.style.opacity = ''
      }
      if (blowing && !r.item.stars) {
        // data-blow on the node softens the breath (long texts stay easy to read under the cursor)
        const soft = Number(r.node?.dataset.blow ?? 1)
        const [bx, by] = this.blowAt(cx + l.x * scale, cy + l.y * scale, l.seed)
        ox += (bx * soft) / scale
        oy += (by * soft) / scale
      }
      const key = Math.abs(ox) < 0.15 && Math.abs(oy) < 0.15 ? '' : `translate(${ox.toFixed(1)}px, ${oy.toFixed(1)}px)`
      if (key !== l.last) {
        l.last = key
        l.el.style.transform = key
      }
    }
  }
}

export { P, K, END }
