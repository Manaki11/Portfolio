import { useRef } from 'react'
import { TABS, useTimeline } from '@/hooks/useTimeline'
import { Hero } from '@/components/Hero'
import { Longs, Shorts } from '@/components/VideoSections'
import { Channels } from '@/components/Channels'
import { Contact } from '@/components/Contact'
import { Footer } from '@/components/Footer'

export default function App() {
  const track = useRef<HTMLElement>(null)
  const ruler = useRef<HTMLDivElement>(null)
  const playhead = useRef<HTMLDivElement>(null)
  const timecode = useRef<HTMLSpanElement>(null)
  const active = useTimeline({ track, ruler, playhead, timecode })

  return (
    <>
      <a className="skip-link" href="#travaux">Aller aux montages</a>

      <header>
        <div className="titlebar">
          <span className="mark" aria-hidden="true">MP</span>
          <span>Marko Peric — Portfolio</span>
          <span className="where mono">Belfort · à distance</span>
        </div>
        <nav aria-label="Navigation principale">
          {TABS.map((tab) => (
            <a
              key={tab.name}
              className={`wtab${active === tab.name ? ' on' : ''}`}
              href={tab.href}
              aria-current={active === tab.name ? 'true' : undefined}
            >
              {tab.label}
            </a>
          ))}
        </nav>
        <div
          className="ruler"
          ref={ruler}
          role="slider"
          tabIndex={0}
          aria-label="Position dans la page"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={0}
        >
          <span className="tc mono" ref={timecode} aria-hidden="true">00:00:00:00</span>
          <div className="playhead" ref={playhead} />
        </div>
      </header>

      <main id="travaux" ref={track}>
        <Hero />
        <Longs />
        <Shorts />
        <Channels />
        <Contact />
      </main>

      <Footer />
    </>
  )
}
