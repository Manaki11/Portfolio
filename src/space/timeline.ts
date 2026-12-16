import type { ImageLook } from './sample'

// Timeline of the journey. Distances are in CSS pixels; S is the scroll position in screen heights.
// An element at depth z appears at scale 1 when the camera sits P pixels in front of it.

export const P = 1000 // perspective, shared by the CSS layer and the WebGL camera
export const K = 600 // camera travel per screen height of scroll
export const END = 23.2 // scroll length of the journey, in screens

export const camZ = (S: number) => P - S * K
const zAt = (Sc: number) => -Sc * K

/** [form start, formed, dissolve start, dissolved] in screens */
export type Win = [number, number, number, number]

export interface Item {
  id: string
  kind: 'dom' | 'char'
  x: number
  y: number
  z: number
  win: Win
  /** Particle alpha while formed: 1 keeps the star shape, 0 hands over to the HTML */
  keep: number
  /** Under the cursor, the solid HTML turns into its stars */
  stars?: boolean
  /** Overall particle opacity */
  opacity: number
  /** Characters: camera distance at form start and at dissolve end */
  follow?: [number, number]
  src?: string
  /** Characters: world height */
  height?: number
  /** Characters: how the cutout turns into stars */
  look?: ImageLook
  /** Scroll position where the element is best seen (keyboard focus jumps here) */
  focusAt: number
}

export interface Chapter {
  id: string
  label: string
  at: number
}

export const CHAPTERS: Chapter[] = [
  { id: 'accueil', label: 'Accueil', at: 0 },
  { id: 'presentation', label: 'Qui je suis ?', at: 1.7 },
  { id: 'longues', label: 'Vidéos longues', at: 3.4 },
  { id: 'courtes', label: 'Vidéos courtes', at: 10.8 },
  { id: 'chaines', label: 'Collaborations', at: 17.4 },
  { id: 'reseaux', label: 'Contact', at: END },
]

const win = (Sc: number, hold: number, fin: number, fout: number): Win => [
  Sc - hold / 2 - fin,
  Sc - hold / 2,
  Sc + hold / 2,
  Sc + hold / 2 + fout,
]

interface CharSpec {
  id: string
  src: string
  aspect: number // width / height of the cutout
  /** horizontal centre, fraction of the viewport width (desktop) */
  x: number
  /** height on screen at the closest formed point, fraction of the viewport height */
  size: number
  /** widest it may get, fraction of the viewport width (desktop) */
  maxW: number
  /** vertical offset, fraction of the viewport height (positive is lower) */
  dy?: number
  win: Win
  follow: [number, number]
  opacity: number
  look: ImageLook
}

export const CHARACTERS = {
  kaneki: { src: 'characters/kaneki.png', aspect: 474 / 520 },
  lelouch: { src: 'characters/lelouch.png', aspect: 560 / 315 },
  aizen: { src: 'characters/aizen.png', aspect: 474 / 469 },
  itachi: { src: 'characters/itachi.png', aspect: 520 / 517 },
} as const

const LOOK_BG: ImageLook = { light: 0.9, pow: 1.5, edge: 0.55, blur: 3, fade: 0.42, cy: 0.5, top: 0.14 }
// Kaneki: fewer stars on the pale skin, sharper contours (eyes, ear, hairline); the top of the hair melts
// into the sky over a third of the height so the frame's upper edge never shows
const LOOK_KANEKI: ImageLook = { light: 0.5, pow: 2.4, edge: 1.05, blur: 2, fade: 0.4, cy: 0.5, top: 0.34 }

// Offsets of the scattered videos and channels, as fractions of the viewport
const LONG_POS = [
  [0.24, -0.12], [-0.25, 0.1], [0.22, 0.14], [-0.22, -0.14], [0.26, 0.02], [-0.26, 0.04], [0.2, -0.16],
]
const SHORT_POS = [
  [-0.3, -0.16], [0.28, 0.12], [-0.12, 0.22], [0.34, -0.2], [-0.36, 0.1],
  [0.1, -0.24], [-0.22, 0.2], [0.3, -0.04], [-0.06, 0.24], [0.22, -0.14],
]
const CHANNEL_POS = [
  [0.16, -0.18], [0.34, 0.12], [0.04, 0.2], [0.28, -0.22], [0.1, 0.02], [0.36, -0.04], [-0.02, -0.12], [0.22, 0.22],
]

export function buildTimeline(W: number, H: number, counts: { longs: number; shorts: number; channels: number }) {
  const mobile = W < 720
  const items: Item[] = []
  const dom = (id: string, x: number, y: number, Sc: number, w: Win, keep = 0) =>
    items.push({ id, kind: 'dom', x, y, z: zAt(Sc), win: w, keep, opacity: 1, focusAt: (w[1] + w[2]) / 2 })

  const char = (c: CharSpec) => {
    // Size at the closest formed point (end of the hold); the radial fade softens every edge
    const t = (c.win[2] - c.win[0]) / (c.win[3] - c.win[0])
    const dPeak = c.follow[0] + (c.follow[1] - c.follow[0]) * t
    const hScreen = Math.min(H * c.size, (mobile ? W * 1.1 : W * c.maxW) / c.aspect)
    const scale = dPeak / P
    items.push({
      id: c.id,
      kind: 'char',
      x: (mobile ? 0 : c.x * W) * scale,
      y: H * (0.07 + (c.dy ?? 0)) * scale,
      z: 0,
      win: c.win,
      keep: 1,
      opacity: mobile ? c.opacity * 0.6 : c.opacity,
      follow: c.follow,
      src: c.src,
      height: hScreen * scale,
      look: c.look,
      focusAt: (c.win[1] + c.win[2]) / 2,
    })
  }

  // Scattered in depth: visible from far, gathering early, dispersing slowly as the camera passes
  const scattered = (id: string, x: number, y: number, Sc: number, earliest: number, ahead: number) => {
    const s0 = Math.max(Sc - ahead, earliest)
    dom(id, x, y, Sc, [s0, s0 + 0.6, Sc + 0.3, Sc + 1.05])
  }

  // Hero title, top centre: formed at S = 0, scattered by the first scroll
  dom('title', 0, -H / 2 + (mobile ? 150 : 190), 0, [-1, -0.5, 0.02, 0.75], 1)
  // Editing software, bottom centre of the welcome screen (above the chapter bar on mobile), drawn in stars only
  dom('tools', 0, H / 2 - (mobile ? 124 : 100), 0, [-1, -0.5, 0.02, 0.7], 1)
  for (const it of items) if (it.id === 'title' || it.id === 'tools') it.stars = true

  // Chapter 1: presentation, Kaneki on the right
  dom('about', mobile ? 0 : -W * 0.19, mobile ? -H * 0.04 : 0, 1.7, [0.4, 1.1, 2.2, 3.0])
  char({ id: 'kaneki', ...CHARACTERS.kaneki, x: 0.27, size: 0.96, maxW: 0.6, dy: 0.05, win: [0.35, 1.1, 2.3, 3.05], follow: [1500, 950], opacity: 1, look: LOOK_KANEKI })

  // Chapter 2: long videos scattered in depth, Lelouch large on the left in the background
  dom('label-longues', 0, -H * 0.3, 3.4, [2.95, 3.3, 3.5, 4.2])
  const spreadX = mobile ? 0.8 : 1
  const spreadY = mobile ? 1.55 : 1
  for (let k = 0; k < counts.longs; k++) {
    const [fx, fy] = LONG_POS[k % LONG_POS.length]
    scattered(`long-${k}`, (mobile ? fx * 0.5 : fx) * W, fy * H * spreadY, 4.4 + k * 0.82, 3.35, 2.2)
  }
  char({ id: 'lelouch', ...CHARACTERS.lelouch, x: -0.1, size: 1.0, maxW: 1.05, win: [3.0, 3.7, 9.9, 10.6], follow: [2600, 1800], opacity: 0.45, look: LOOK_BG })

  // Chapter 3: Shorts scattered in depth, Aizen large on the right
  dom('label-courtes', 0, -H * 0.32, 10.8, [10.35, 10.7, 10.9, 11.6])
  for (let j = 0; j < counts.shorts; j++) {
    const [fx, fy] = SHORT_POS[j % SHORT_POS.length]
    scattered(`short-${j}`, fx * W * spreadX, fy * H * spreadY, 11.6 + j * 0.5, 10.75, 2.4)
  }
  char({ id: 'aizen', ...CHARACTERS.aizen, x: 0.2, size: 1.05, maxW: 0.75, win: [10.3, 11.0, 16.4, 17.1], follow: [2300, 1650], opacity: 0.6, look: LOOK_BG })

  // Chapter 4: collaborations scattered in depth, Itachi large on the left
  dom('label-chaines', 0, -H * 0.32, 17.4, [16.95, 17.3, 17.5, 18.2])
  for (let j = 0; j < counts.channels; j++) {
    const [fx, fy] = CHANNEL_POS[j % CHANNEL_POS.length]
    const x = mobile ? (fx - 0.18) * W * 1.4 : fx * W
    scattered(`channel-${j}`, x, fy * H * spreadY, 18.1 + j * 0.45, 17.35, 2)
  }
  char({ id: 'itachi', ...CHARACTERS.itachi, x: -0.2, size: 1.1, maxW: 0.8, win: [16.9, 17.6, 21.6, 22.3], follow: [2300, 1650], opacity: 0.6, look: LOOK_BG })

  // Chapter 5: contacts and legal notices, closest to the glow; never dissolves
  dom('contact', 0, 0, END, [21.9, 22.7, 99, 100])

  return { items, mobile }
}
