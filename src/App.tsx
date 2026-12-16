import { useCallback, useEffect, useRef, useState } from 'react'
import { longs, shorts, type Video } from '@/data/videos'
import channels from '@/data/channels.json'
import { DISCORD, EMAIL, SOCIALS } from '@/data/site'
import { Space } from '@/space/engine'
import { buildTimeline, CHAPTERS, CHARACTERS, END } from '@/space/timeline'
import { Loader } from '@/components/Loader'
import { Modal, type ModalContent } from '@/components/Modal'
import { Split } from '@/components/Split'
import { Thumb, dotMask } from '@/components/Thumb'
import { CopyButton } from '@/components/ui/copy-button'
import { Button } from '@/components/ui/button'

const BASE = import.meta.env.BASE_URL
const thumbUrl = (v: Video) => `https://i.ytimg.com/vi/${v.id}/${v.thumb}.jpg`

const TOOLS = [
  { name: 'Adobe Premiere Pro', src: 'tools/premiere-pro.png' },
  { name: 'Adobe After Effects', src: 'tools/after-effects.png' },
]

const FONTS = ['700 64px Unbounded', '600 32px Unbounded', '400 16px "Space Grotesk"', '500 16px "Space Grotesk"']

function withTimeout<T>(p: Promise<T>, ms: number) {
  return Promise.race([p, new Promise<void>((r) => setTimeout(r, ms))])
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = src
  })
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M8 5.5v13l11-6.5z" />
    </svg>
  )
}

export default function App() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const world = useRef<HTMLElement>(null)
  const space = useRef<Space | null>(null)
  const spacer = useRef<HTMLDivElement>(null)
  const nodes = useRef(new Map<string, HTMLElement>())
  const [progress, setProgress] = useState(0)
  const [chapter, setChapter] = useState(0)
  const [modal, setModal] = useState<ModalContent | null>(null)

  const reg = useCallback(
    (id: string) => (el: HTMLElement | null) => {
      if (el) nodes.current.set(id, el)
      else nodes.current.delete(id)
    },
    [],
  )

  useEffect(() => {
    const html = document.documentElement
    html.classList.add('is-loading')
    history.scrollRestoration = 'manual'
    html.style.setProperty('--dots', `url(${dotMask()})`)
    window.scrollTo(0, 0)
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const s = new Space(canvas.current!, world.current!, { reduced, onChapter: setChapter })
    space.current = s

    const images = new Map<string, HTMLImageElement>()
    const tasks: Promise<unknown>[] = [
      withTimeout(Promise.all(FONTS.map((f) => document.fonts.load(f))).then(() => document.fonts.ready), 4000),
      // Logos must be decoded before they are drawn into stars
      ...TOOLS.map((t) => loadImage(BASE + t.src).catch(() => undefined)),
      ...Object.values(CHARACTERS).map((c) =>
        loadImage(BASE + c.src)
          .then((img) => void images.set(c.src, img))
          .catch(() => undefined),
      ),
    ]
    // A request that never answers must not hold the visitor on the loader
    tasks.forEach((t, i) => (tasks[i] = withTimeout(t, 8000)))
    let doneCount = 0
    let cancelled = false
    // Progress only moves forward, and a cancelled run (StrictMode mounts twice) must not pull it back
    const advance = (v: number) => !cancelled && setProgress((p) => Math.max(p, v))
    tasks.forEach((t) => t.then(() => advance((++doneCount / (tasks.length + 1)) * 0.95)))

    let size = { w: window.innerWidth, h: window.innerHeight }
    const build = () => {
      // Fixed scroll length in px: mobile browser bars must not shift the journey; keep the position on rebuild
      const at = s.position
      if (spacer.current) spacer.current.style.height = `${(END + 1) * window.innerHeight}px`
      window.scrollTo(0, s.scrollFor(at))
      const { items } = buildTimeline(window.innerWidth, window.innerHeight, {
        longs: longs.length,
        shorts: shorts.length,
        channels: channels.length,
      })
      s.setItems(items, nodes.current, images)
    }
    Promise.all(tasks).then(() => {
      if (cancelled) return
      try {
        build()
      } catch (err) {
        // Never leave the visitor on the loader: the HTML layer still works without the stars
        console.error(err)
      }
      setProgress(1)
    })

    let timer = 0
    const onResize = () => {
      clearTimeout(timer)
      timer = window.setTimeout(() => {
        s.resize()
        const w = window.innerWidth
        const h = window.innerHeight
        // Mobile browser bars change the height a little while scrolling: only rebuild on real changes
        if (w !== size.w || Math.abs(h - size.h) / size.h > 0.25) {
          size = { w, h }
          build()
        }
      }, 200)
    }
    window.addEventListener('resize', onResize)
    return () => {
      cancelled = true
      window.removeEventListener('resize', onResize)
      clearTimeout(timer)
      s.destroy()
      space.current = null
    }
  }, [])

  const onLoaded = useCallback(() => {
    document.documentElement.classList.remove('is-loading')
    space.current?.start()
  }, [])

  const jump = (at: number) => window.scrollTo({ top: space.current?.scrollFor(at) ?? 0, behavior: 'auto' })
  const play = (video: Video, vertical: boolean) => setModal({ type: 'video', video, vertical })

  return (
    <>
      <Loader progress={progress} onDone={onLoaded} />
      <canvas ref={canvas} className="space-canvas" aria-hidden="true" />

      <main ref={world} className="world">
        {/* Drawn only in stars: the HTML stays invisible, for screen readers and search engines */}
        <h1 ref={reg('title')} data-item="title" data-ghost className="node title">
          <span className="title-main" data-density="0.3" data-dot="1">
            Manaki
          </span>
          <span className="title-sub" data-density="1" data-dot="0.62">
            Portfolio | Monteur vidéo
          </span>
        </h1>

        <ul ref={reg('tools')} data-item="tools" data-ghost className="node tools" aria-label="Logiciels">
          {TOOLS.map((t) => (
            <li key={t.src}>
              <img src={BASE + t.src} alt={t.name} width="240" height="234" data-sample decoding="async" />
            </li>
          ))}
        </ul>

        <section ref={reg('about')} data-item="about" data-frame="16" data-density="0.35" data-blow="0.55" className="node hud about" aria-labelledby="about-h">
          <h2 id="about-h" className="hud-label" data-stars data-density="1" data-dot="0.62">
            Qui je suis ?
          </h2>
          <p>
            <Split text="Je m'appelle Marko, connu sous le pseudo Manaki sur les réseaux. Je suis monteur vidéo et j'accompagne les créateurs dans la réalisation de leurs contenus." />
          </p>
          <p>
            <Split text="Mon objectif est simple : vous permettre de déléguer votre montage en toute confiance. Je m'engage à respecter les délais, à rester réactif et à vous tenir informé à chaque étape du projet." />
          </p>
          <p>
            <Split text="Vous avez une idée ? Je m'occupe de lui donner vie." />
          </p>
        </section>

        <h2 ref={reg('label-longues')} data-item="label-longues" className="node chapter-label" data-stars data-dot="0.62">
          <span>Vidéos longues</span>
        </h2>
        {longs.map((v, k) => (
          <article key={v.id} ref={reg(`long-${k}`)} data-item={`long-${k}`} data-frame="12" className="node card long">
            <button type="button" className="card-media" data-fill onClick={() => play(v, false)} aria-label={`Lire : ${v.playerTitle}`}>
              <Thumb src={thumbUrl(v)} width={v.thumbWidth} height={v.thumbHeight} />
              <span className="play">
                <PlayIcon />
              </span>
            </button>
            <div className="card-meta">
              <p className="card-kicker">
                <Split text={[v.channel, v.tag, v.duration].filter(Boolean).join(' · ')} />
              </p>
              <h3 className="card-title">
                <Split text={v.title} />
              </h3>
            </div>
          </article>
        ))}

        <h2 ref={reg('label-courtes')} data-item="label-courtes" className="node chapter-label" data-stars data-dot="0.62">
          <span>Vidéos courtes</span>
        </h2>
        {shorts.map((v, j) => (
          <button
            key={v.id}
            type="button"
            ref={reg(`short-${j}`)}
            data-item={`short-${j}`}
            data-frame="8"
            className="node short"
            onClick={() => play(v, true)}
            aria-label={`Lire : ${v.playerTitle}`}
          >
            <span className="short-media" data-fill>
              <Thumb src={thumbUrl(v)} />
              <span className="play">
                <PlayIcon />
              </span>
            </span>
            <span className="short-title">
              <Split text={v.title} />
            </span>
          </button>
        ))}

        <h2 ref={reg('label-chaines')} data-item="label-chaines" className="node chapter-label" data-stars data-dot="0.62">
          <span>Collaborations</span>
        </h2>
        {channels.map((c, j) => (
          <a
            key={c.handle}
            ref={reg(`channel-${j}`)}
            data-item={`channel-${j}`}
            className="node channel"
            href={c.url}
            target="_blank"
            rel="noopener noreferrer"
          >
            <span className="avatar" data-fill="circle">
              <img src={`${BASE}avatars/${c.avatar}`} alt="" width="160" height="160" decoding="async" />
            </span>
            <span className="channel-name">
              <Split text={c.name} />
            </span>
            <span className="channel-subs">
              <Split text={`${c.subs} abonnés`} />
            </span>
          </a>
        ))}

        <section ref={reg('contact')} data-item="contact" data-density="0.5" className="node contact" aria-labelledby="contact-h">
          <h2 id="contact-h" className="chapter-label" data-stars data-density="1" data-dot="0.62">
            <span>Contact</span>
          </h2>
          <ul className="socials">
            <li className="social" data-frame="10">
              <a className="social-link" href={`mailto:${EMAIL}`}>
                <span className="social-label">
                  <Split text="Email" />
                </span>
                <span className="social-handle">
                  <Split text={EMAIL} />
                </span>
              </a>
              <CopyButton value={EMAIL} size="sm" aria-label="Copier l'adresse email" copiedLabel="Copié" className="social-copy" />
            </li>
            <li className="social" data-frame="10">
              <span className="social-link">
                <span className="social-label">
                  <Split text="Discord" />
                </span>
                <span className="social-handle">
                  <Split text={DISCORD} />
                </span>
              </span>
              <CopyButton value={DISCORD} size="sm" aria-label="Copier le pseudo Discord" copiedLabel="Copié" className="social-copy" />
            </li>
            {SOCIALS.map((s) => (
              <li key={s.url} className="social" data-frame="10">
                <a className="social-link" href={s.url} target="_blank" rel="noopener noreferrer">
                  <span className="social-label">
                    <Split text={s.label} />
                  </span>
                  <span className="social-handle">
                    <Split text={s.handle} />
                  </span>
                </a>
              </li>
            ))}
          </ul>
          <div className="contact-foot">
            <span>
              <Split text="Marko Peric, monteur vidéo, entrepreneur individuel" />
            </span>
            <Button variant="ghost" size="xs" shape="rounded" onClick={() => setModal({ type: 'legal' })}>
              Mentions légales
            </Button>
          </div>
        </section>
      </main>

      <nav className="chapters" aria-label="Chapitres">
        <ol>
          {CHAPTERS.map((c, i) => (
            <li key={c.id}>
              <button type="button" aria-current={i === chapter ? 'step' : undefined} onClick={() => jump(c.at)}>
                <span className="chapters-label">{c.label}</span>
                <span className="chapters-tick" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ol>
      </nav>

      <div ref={spacer} className="scroll-length" style={{ height: `${(END + 1) * 100}vh` }} aria-hidden="true" />
      <Modal content={modal} onClose={() => setModal(null)} />
    </>
  )
}
