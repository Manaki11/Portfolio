// Turns HTML elements and character cutouts into target points for the star particles.
// Coordinates are local to the element centre, in CSS pixels, y pointing down.

export interface Cloud {
  /** x, y, z per point */
  pos: Float32Array
  /** brightness per point, 0..1 */
  bright: Float32Array
  /** Alpha once formed: 1 keeps the star (contours), 0 hands over to the HTML, 2 = text drawn only in stars */
  keep: Float32Array
  /** dot size factor, 1 = normal */
  size: Float32Array
  count: number
}

const gauss = () => {
  let u = 0
  while (u === 0) u = Math.random()
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * Math.random())
}

/** Points scattered around a rectangle's edges: dense on the line, sparser outwards, fading into black. */
function starEdge(x: number, y: number, w: number, h: number, spread: number, density: number, out: number[]) {
  const per = 2 * (w + h)
  const n = Math.round(per * density)
  for (let i = 0; i < n; i++) {
    let t = Math.random() * per
    let px: number, py: number, nx: number, ny: number
    if (t < w) [px, py, nx, ny] = [x + t, y, 0, -1]
    else if ((t -= w) < h) [px, py, nx, ny] = [x + w, y + t, 1, 0]
    else if ((t -= h) < w) [px, py, nx, ny] = [x + w - t, y + h, 0, 1]
    else [px, py, nx, ny] = [x, y + h - (t - w), -1, 0]
    // Exponential falloff: most points near the edge, a few drifting away; slightly more outside than inside
    const d = -Math.log(1 - Math.random()) * spread * (Math.random() < 0.7 ? 1 : -0.45)
    const j = gauss() * 2
    const bright = (0.25 + 0.75 * Math.exp(-Math.abs(d) / (spread * 0.9))) * (0.55 + Math.random() * 0.45)
    out.push(px + nx * d + ny * j, py + ny * d + nx * j, bright)
  }
}

function starRing(cx: number, cy: number, r: number, spread: number, density: number, out: number[]) {
  const n = Math.round(2 * Math.PI * r * density)
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2
    const d = -Math.log(1 - Math.random()) * spread * (Math.random() < 0.7 ? 1 : -0.4)
    const bright = (0.25 + 0.75 * Math.exp(-Math.abs(d) / spread)) * (0.55 + Math.random() * 0.45)
    out.push(cx + Math.cos(a) * (r + d), cy + Math.sin(a) * (r + d), bright)
  }
}

function pick(data: Uint8ClampedArray, w: number, h: number, max: number, step: number, weight: (i: number) => number) {
  const cand: number[] = []
  const wts: number[] = []
  let total = 0
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      const i = (y * w + x) * 4
      const v = weight(i)
      if (v > 0.02) {
        cand.push(x, y)
        wts.push(v)
        total += v
      }
    }
  }
  const k = total > 0 ? Math.min(1, max / total) : 0
  const out: number[] = []
  for (let n = 0; n < wts.length; n++) {
    if (Math.random() < wts[n] * k) out.push(n)
  }
  return { cand, wts, out }
}

/**
 * Draws the element's frames, picture areas and every word of its text into a canvas, then picks points
 * on what was drawn. The element must be laid out at scale 1 when this runs.
 */
export function sampleElement(el: HTMLElement, max: number): Cloud {
  const box = el.getBoundingClientRect()
  const w = Math.max(1, Math.ceil(box.width))
  const h = Math.max(1, Math.ceil(box.height))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  // Colour channels carry per-pixel settings: red = dot size, green = alpha once formed
  ctx.fillStyle = 'rgb(255, 0, 255)'
  ctx.strokeStyle = 'rgb(255, 0, 255)'

  // Contours made of stars, kept lit while the element is formed
  const edge: number[] = []
  const frames = [el, ...el.querySelectorAll<HTMLElement>('[data-frame]')].filter((n) => n.dataset.frame !== undefined)
  for (const f of frames) {
    const r = f.getBoundingClientRect()
    starEdge(r.left - box.left, r.top - box.top, r.width, r.height, Number(f.dataset.frame) || 10, 0.5, edge)
  }
  for (const f of el.querySelectorAll<HTMLElement>('[data-fill]')) {
    const r = f.getBoundingClientRect()
    ctx.globalAlpha = 0.14
    if (f.dataset.fill === 'circle') {
      ctx.beginPath()
      ctx.arc(r.left - box.left + r.width / 2, r.top - box.top + r.height / 2, r.width / 2, 0, Math.PI * 2)
      ctx.fill()
      starRing(r.left - box.left + r.width / 2, r.top - box.top + r.height / 2, r.width / 2, 7, 0.6, edge)
    } else {
      ctx.fillRect(r.left - box.left, r.top - box.top, r.width, r.height)
    }
    ctx.globalAlpha = 1
  }

  // Pictures meant to be drawn in stars (logos)
  for (const im of el.querySelectorAll<HTMLImageElement>('img[data-sample]')) {
    if (!im.complete || !im.naturalWidth) continue
    const r = im.getBoundingClientRect()
    ctx.drawImage(im, r.left - box.left, r.top - box.top, r.width, r.height)
  }

  // Text, word by word, in the element's own fonts
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  const range = document.createRange()
  ctx.textBaseline = 'middle'
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    const parent = node.parentElement
    if (!parent || parent.closest('[data-nosample], .sr-only, .social-copy')) continue
    const cs = getComputedStyle(parent)
    if (cs.visibility === 'hidden' || cs.display === 'none') continue
    // data-dot (size), data-density (how many stars), data-keep (stays lit)
    const opt = (name: string, fallback: number) => {
      const v = parent.closest<HTMLElement>(`[data-${name}]`)?.getAttribute(`data-${name}`)
      return v == null || v === '' ? fallback : Number(v)
    }
    ctx.globalAlpha = opt('density', 1)
    // blue 0 = text drawn only in stars (data-stars): lit from the start and scattered by the cursor
    const only = parent.closest('[data-stars]') ? 0 : 255
    ctx.fillStyle = `rgb(${Math.round(opt('dot', 1) * 255)}, ${Math.round(opt('keep', 0) * 255)}, ${only})`
    ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`
    if ('letterSpacing' in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = cs.letterSpacing === 'normal' ? '0px' : cs.letterSpacing
    const text = node.data
    for (const m of text.matchAll(/\S+/g)) {
      range.setStart(node, m.index!)
      range.setEnd(node, m.index! + m[0].length)
      const r = range.getClientRects()[0]
      if (!r) continue
      let word = m[0]
      if (cs.textTransform === 'uppercase') word = word.toUpperCase()
      ctx.fillText(word, r.left - box.left, r.top - box.top + r.height / 2)
    }
  }

  ctx.globalAlpha = 1
  const { data } = ctx.getImageData(0, 0, w, h)
  const step = w * h > 400000 ? 2 : 1
  const { cand, out } = pick(data, w, h, max, step, (i) => data[i + 3] / 255)
  const n = out.length + edge.length / 3
  const pos = new Float32Array(n * 3)
  const bright = new Float32Array(n)
  const keep = new Float32Array(n)
  const size = new Float32Array(n).fill(1)
  out.forEach((c, k) => {
    const x = cand[c * 2]
    const y = cand[c * 2 + 1]
    const i = (y * w + x) * 4
    pos[k * 3] = x - w / 2 + (Math.random() - 0.5) * step
    pos[k * 3 + 1] = y - h / 2 + (Math.random() - 0.5) * step
    pos[k * 3 + 2] = (Math.random() - 0.5) * 6
    bright[k] = 0.75 + Math.random() * 0.25
    size[k] = Math.max(0.3, data[i] / 255)
    keep[k] = data[i + 2] < 128 ? 2 : data[i + 1] / 255
  })
  for (let e = 0, k = out.length; e < edge.length; e += 3, k++) {
    pos[k * 3] = edge[e] - w / 2
    pos[k * 3 + 1] = edge[e + 1] - h / 2
    pos[k * 3 + 2] = gauss() * 6
    bright[k] = edge[e + 2]
    keep[k] = 1
  }
  return { pos, bright, keep, size, count: n }
}

export interface ImageLook {
  /** weight of light in the density */
  light: number
  /** exponent on light: higher keeps fewer stars on pale skin */
  pow: number
  /** weight of contours */
  edge: number
  /** blur radius before contours are measured */
  blur: number
  /** radial fade: where it starts (0 centre, 1 image edge) */
  fade: number
  /** vertical centre of the fade, 0..1 from the top */
  cy: number
  /** extra fade from the top edge, as a fraction of the height (hair cut by the frame melts away) */
  top: number
}

export const DEFAULT_LOOK: ImageLook = { light: 0.9, pow: 1.5, edge: 0.55, blur: 3, fade: 0.5, cy: 0.5, top: 0.1 }

/** Point cloud of a cutout: density follows light and ink lines, depth follows light (2.5D relief). */
export function sampleImage(img: HTMLImageElement, height: number, max: number, look: ImageLook = DEFAULT_LOOK): Cloud {
  const w = img.naturalWidth
  const h = img.naturalHeight
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(img, 0, 0)
  const { data } = ctx.getImageData(0, 0, w, h)
  // Light and alpha per pixel, plus contours of a blurred copy so manga hatching does not flatten the shape
  const L = new Float32Array(w * h)
  const A = new Float32Array(w * h)
  for (let i = 0; i < w * h; i++) {
    L[i] = data[i * 4] / 255
    A[i] = data[i * 4 + 3] / 255
  }
  const blur = (src: Float32Array, r: number) => {
    const tmp = new Float32Array(w * h)
    const out = new Float32Array(w * h)
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let acc = 0
        for (let k = -r; k <= r; k++) acc += src[y * w + Math.min(w - 1, Math.max(0, x + k))]
        tmp[y * w + x] = acc / (2 * r + 1)
      }
    }
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let acc = 0
        for (let k = -r; k <= r; k++) acc += tmp[Math.min(h - 1, Math.max(0, y + k)) * w + x]
        out[y * w + x] = acc / (2 * r + 1)
      }
    }
    return out
  }
  // Blur light weighted by alpha so the silhouette's outline counts as a contour too
  const LA = new Float32Array(w * h)
  for (let i = 0; i < w * h; i++) LA[i] = (0.15 + 0.85 * L[i]) * A[i]
  const B = blur(LA, look.blur)
  // Radial fade so the figure melts into the sky with no straight cut
  const F = new Float32Array(w * h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const r = Math.hypot((x / w - 0.5) / 0.5, (y / h - look.cy) / 0.5)
      const t = Math.min(1, Math.max(0, (r - look.fade) / (1.02 - look.fade)))
      const u = Math.min(1, y / h / look.top)
      F[y * w + x] = (1 - t * t * (3 - 2 * t)) * u * u * (3 - 2 * u)
    }
  }
  const E = new Float32Array(w * h)
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x
      E[i] = Math.min(1, Math.hypot(B[i + 1] - B[i - 1], B[i + w] - B[i - w]) * 6)
    }
  }
  const { cand, out } = pick(data, w, h, max, 1, (i) => {
    const p = i / 4
    const a = A[p] * F[p]
    if (a < 0.03) return 0
    return a * (0.035 + look.light * Math.pow(L[p], look.pow) + look.edge * E[p])
  })
  const s = height / h
  const pos = new Float32Array(out.length * 3)
  const bright = new Float32Array(out.length)
  const keep = new Float32Array(out.length).fill(1)
  out.forEach((n, k) => {
    const x = cand[n * 2]
    const y = cand[n * 2 + 1]
    const i = y * w + x
    const l = L[i]
    const e = E[i]
    pos[k * 3] = (x - w / 2 + Math.random() - 0.5) * s
    pos[k * 3 + 1] = (y - h / 2 + Math.random() - 0.5) * s
    pos[k * 3 + 2] = (l - 0.5) * height * 0.08 + (Math.random() - 0.5) * height * 0.01
    bright[k] = (0.28 + 0.72 * Math.max(l * (0.6 + 0.4 * look.light), e * 0.9)) * A[i] * (0.35 + 0.65 * F[i])
  })
  return { pos, bright, keep, size: new Float32Array(out.length).fill(1), count: out.length }
}
