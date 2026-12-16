import { useEffect, useRef, useState } from 'react'

const MIN_DURATION = 1.8 // s, so the counter reads as a count and not a flash

/** Black screen, a rotating geometric star and a counter from 0 to 100 %. */
export function Loader({ progress, onDone }: { progress: number; onDone: () => void }) {
  const [shown, setShown] = useState(0)
  const [leaving, setLeaving] = useState(false)
  const [gone, setGone] = useState(false)
  const target = useRef(progress)
  const done = useRef(onDone)
  target.current = progress
  done.current = onDone

  useEffect(() => {
    const t0 = performance.now()
    let value = 0
    let raf = 0
    const tick = (now: number) => {
      const cap = Math.min(target.current, (now - t0) / 1000 / MIN_DURATION)
      value += (cap * 100 - value) * 0.12
      if (cap >= 1 && value > 99.5) value = 100
      setShown(Math.floor(value))
      if (value >= 100) {
        setLeaving(true)
        setTimeout(() => {
          setGone(true)
          done.current()
        }, 700)
        return
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])

  if (gone) return null
  return (
    <div className={`loader${leaving ? ' is-leaving' : ''}`} role="status" aria-live="off" aria-label={`Chargement ${shown} %`}>
      <svg className="loader-star" viewBox="-50 -50 100 100" aria-hidden="true">
        <polygon points="0,-44 10.3,-14.2 41.8,-13.6 16.7,5.4 25.9,35.6 0,17.6 -25.9,35.6 -16.7,5.4 -41.8,-13.6 -10.3,-14.2" />
      </svg>
      <span className="loader-count">{shown} %</span>
    </div>
  )
}
