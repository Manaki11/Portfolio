import { useEffect, useState, type RefObject } from 'react'

// Durée totale affichée par le timecode de la règle : 2:00 à 25 images/s
const FPS = 25
const TOTAL_FRAMES = 2 * 60 * FPS

interface TimelineRefs {
  track: RefObject<HTMLElement | null>
  ruler: RefObject<HTMLDivElement | null>
  playhead: RefObject<HTMLDivElement | null>
  timecode: RefObject<HTMLSpanElement | null>
}

/** Sections suivies par les onglets : nom de l'onglet et id de l'élément dans la timeline */
export const TABS = [
  { name: 'travaux', href: '#titre-section', label: 'Travaux', el: 'titre-section' },
  { name: 'longs', href: '#longs', label: 'Vidéos longues', el: 'longs' },
  { name: 'shorts', href: '#shorts', label: 'Shorts', el: 'shorts' },
  { name: 'chaines', href: '#chaines', label: 'Chaînes', el: 'chaines' },
  { name: 'contact', href: '#contact', label: 'Contact', el: 'contact' },
] as const

const pad = (n: number) => (n < 10 ? '0' : '') + n

/**
 * Timeline horizontale : <main> défile de gauche à droite, comme une séquence Premiere Pro.
 * Règle avec tête de lecture et timecode, scrub à la souris, molette et clavier.
 * Renvoie le nom de l'onglet actif.
 */
export function useTimeline({ track: trackRef, ruler: rulerRef, playhead: playheadRef, timecode: tcRef }: TimelineRefs) {
  const [active, setActive] = useState<string>(TABS[0].name)

  useEffect(() => {
    const track = trackRef.current
    const ruler = rulerRef.current
    const playhead = playheadRef.current
    const tcEl = tcRef.current
    if (!track || !ruler || !playhead || !tcEl) return

    const root = document.documentElement
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const maxScroll = () => Math.max(0, track.scrollWidth - track.clientWidth)
    const scrollTrackTo = (left: number, smooth: boolean) =>
      track.scrollTo({ left, behavior: smooth && !reduceMotion.matches ? 'smooth' : 'instant' })
    const updateViewHeight = () => root.style.setProperty('--pp-view-h', track.clientHeight - 16 + 'px')
    const sectionOf = (el: Element | null) => el?.closest<HTMLElement>('main > section') ?? null

    // Liens internes (onglets, boutons du premier écran) : glissement jusqu'à la section
    const onLinkClick = (e: MouseEvent) => {
      const link = (e.target as Element | null)?.closest?.<HTMLAnchorElement>('a[href^="#"]')
      if (!link) return
      const href = link.getAttribute('href')!
      const target = document.getElementById(href.slice(1))
      if (!target || target === track) return
      const section = sectionOf(target)
      if (!section) return
      e.preventDefault()
      // Le focus avant le glissement : posé après, il interrompt le défilement fluide
      section.focus({ preventScroll: true })
      history.replaceState?.(null, '', href)
      scrollTrackTo(section.offsetLeft - 8, true)
    }

    // Onglet actif selon la section sous la tête de lecture
    const sections = TABS.map((t) => ({ name: t.name, el: document.getElementById(t.el) })).filter(
      (s): s is { name: (typeof TABS)[number]['name']; el: HTMLElement } => s.el !== null,
    )
    const updateActiveTab = (progress: number) => {
      let name: string = sections[0]?.name ?? ''
      const mark = track.scrollLeft + track.clientWidth * 0.35
      for (const s of sections) if (s.el.offsetLeft <= mark) name = s.name
      if (progress > 0.995 && sections.length) name = sections[sections.length - 1].name
      setActive(name)
    }

    // La tête de lecture et le timecode suivent le défilement
    let ticking = false
    const updateTimecode = () => {
      ticking = false
      const max = maxScroll()
      const progress = max > 0 ? Math.min(1, Math.max(0, track.scrollLeft / max)) : 0
      const f = Math.round(progress * TOTAL_FRAMES)
      const s = Math.floor(f / FPS)
      const tc = `00:${pad(Math.floor(s / 60))}:${pad(s % 60)}:${pad(f % FPS)}`
      tcEl.textContent = tc
      playhead.style.left = progress * (ruler.clientWidth - 8) + 'px'
      ruler.setAttribute('aria-valuenow', String(Math.round(progress * 100)))
      ruler.setAttribute('aria-valuetext', tc)
      updateActiveTab(progress)
    }

    // Scrub : cliquer ou glisser sur la règle déplace la timeline
    const scrollToProgress = (progress: number) => {
      progress = Math.min(1, Math.max(0, progress))
      scrollTrackTo(progress * maxScroll(), false)
      updateTimecode()
    }
    const scrubAt = (clientX: number) => {
      const rect = ruler.getBoundingClientRect()
      scrollToProgress((clientX - rect.left) / Math.max(1, rect.width - 8))
    }
    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return
      e.preventDefault()
      ruler.setPointerCapture(e.pointerId)
      ruler.classList.add('scrubbing')
      // Pas d'aimantation pendant le scrub, sinon la tête saute de section en section
      track.style.scrollSnapType = 'none'
      scrubAt(e.clientX)
    }
    const onPointerMove = (e: PointerEvent) => {
      if (ruler.hasPointerCapture(e.pointerId)) scrubAt(e.clientX)
    }
    const endScrub = (e: PointerEvent) => {
      if (ruler.hasPointerCapture(e.pointerId)) ruler.releasePointerCapture(e.pointerId)
      ruler.classList.remove('scrubbing')
      track.style.scrollSnapType = ''
    }

    // Molette : le défilement vertical devient horizontal.
    // Une section plus haute que l'écran défile d'abord verticalement jusqu'à son bord.
    const wheelDelta = (e: WheelEvent, value: number) => {
      if (e.deltaMode === 1) return value * 40
      if (e.deltaMode === 2) return value * track.clientWidth
      return value
    }
    const canScrollY = (start: EventTarget | null, dy: number) => {
      let el = start as HTMLElement | null
      while (el && el !== track) {
        if (el.scrollHeight > el.clientHeight + 1) {
          const oy = getComputedStyle(el).overflowY
          if (oy === 'auto' || oy === 'scroll') {
            if (dy > 0 && el.scrollTop + el.clientHeight < el.scrollHeight - 1) return true
            if (dy < 0 && el.scrollTop > 0) return true
          }
        }
        el = el.parentElement
      }
      return false
    }
    const onTrackWheel = (e: WheelEvent) => {
      if (e.ctrlKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return
      if (canScrollY(e.target, e.deltaY)) return
      e.preventDefault()
      track.scrollLeft += wheelDelta(e, e.deltaY)
    }
    const onRulerWheel = (e: WheelEvent) => {
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY
      if (!delta) return
      e.preventDefault()
      track.scrollLeft += wheelDelta(e, delta)
    }

    // Clavier sur la règle : flèches = 5 images, Maj + flèches = une seconde, Page préc. / suiv., Début / Fin
    const onRulerKey = (e: KeyboardEvent) => {
      const max = maxScroll()
      if (!max) return
      let progress = track.scrollLeft / max
      const step = (e.shiftKey ? FPS : 5) / TOTAL_FRAMES
      switch (e.key) {
        case 'ArrowRight': case 'ArrowUp': progress += step; break
        case 'ArrowLeft': case 'ArrowDown': progress -= step; break
        case 'PageDown': progress += 0.1; break
        case 'PageUp': progress -= 0.1; break
        case 'Home': progress = 0; break
        case 'End': progress = 1; break
        default: return
      }
      e.preventDefault()
      scrollToProgress(progress)
    }

    // Clavier ailleurs sur la page : les flèches et Page préc. / suiv. avancent dans la timeline
    const onDocKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return
      const t = e.target as Element
      if (t !== document.body && t !== track && !t.matches?.('main > section')) return
      const page = track.clientWidth * 0.8
      const dx = ({ ArrowRight: 80, ArrowLeft: -80, PageDown: page, PageUp: -page, ' ': e.shiftKey ? -page : page } as Record<string, number>)[e.key]
      if (e.key === 'Home') { e.preventDefault(); scrollTrackTo(0, true); return }
      if (e.key === 'End') { e.preventDefault(); scrollTrackTo(maxScroll(), true); return }
      if (dx === undefined) return
      e.preventDefault()
      scrollTrackTo(track.scrollLeft + dx, Math.abs(dx) > 80)
    }

    const onScroll = () => {
      if (!ticking) {
        ticking = true
        requestAnimationFrame(updateTimecode)
      }
    }
    const onResize = () => {
      updateViewHeight()
      updateTimecode()
    }

    document.addEventListener('click', onLinkClick)
    document.addEventListener('keydown', onDocKey)
    ruler.addEventListener('pointerdown', onPointerDown)
    ruler.addEventListener('pointermove', onPointerMove)
    ruler.addEventListener('pointerup', endScrub)
    ruler.addEventListener('pointercancel', endScrub)
    ruler.addEventListener('wheel', onRulerWheel, { passive: false })
    ruler.addEventListener('keydown', onRulerKey)
    track.addEventListener('wheel', onTrackWheel, { passive: false })
    track.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onResize)
    updateViewHeight()
    updateTimecode()

    // Arrivée directe sur une ancre (ex. /#contact)
    if (location.hash) {
      const startSection = sectionOf(document.getElementById(location.hash.slice(1)))
      if (startSection) scrollTrackTo(startSection.offsetLeft - 8, false)
    }

    return () => {
      document.removeEventListener('click', onLinkClick)
      document.removeEventListener('keydown', onDocKey)
      ruler.removeEventListener('pointerdown', onPointerDown)
      ruler.removeEventListener('pointermove', onPointerMove)
      ruler.removeEventListener('pointerup', endScrub)
      ruler.removeEventListener('pointercancel', endScrub)
      ruler.removeEventListener('wheel', onRulerWheel)
      ruler.removeEventListener('keydown', onRulerKey)
      track.removeEventListener('wheel', onTrackWheel)
      track.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onResize)
    }
  }, [trackRef, rulerRef, playheadRef, tcRef])

  return active
}
