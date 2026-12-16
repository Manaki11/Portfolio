/** Thumbnail seen through a dot screen that thins out towards the edges; the sharp picture shows on hover or focus. */
export function Thumb({ src, width, height }: { src: string; width?: number; height?: number }) {
  return (
    <span className="thumb">
      <img className="thumb-dots" src={src} alt="" width={width} height={height} decoding="async" />
      <img className="thumb-sharp" src={src} alt="" width={width} height={height} decoding="async" />
    </span>
  )
}

let mask = ''
/** Builds the dot-screen mask once: dots on a 3 px grid, smaller and sparser towards the edges. */
export function dotMask() {
  if (mask) return mask
  const W = 240
  const H = 240
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const ctx = c.getContext('2d')
  if (!ctx) return ''
  ctx.fillStyle = '#fff'
  const g = 3
  for (let y = g / 2; y < H; y += g) {
    for (let x = g / 2; x < W; x += g) {
      const e = Math.min(x, W - x, y, H - y) / (W * 0.16)
      const k = Math.min(1, e)
      if (Math.random() > 0.25 + 0.75 * k) continue
      ctx.beginPath()
      ctx.arc(x, y, 0.55 + 0.75 * k * (0.75 + Math.random() * 0.25), 0, Math.PI * 2)
      ctx.fill()
    }
  }
  mask = c.toDataURL('image/png')
  return mask
}
