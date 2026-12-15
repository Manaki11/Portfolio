import { useState } from 'react'
import { hero } from '@/data/videos'
import { VideoStage } from '@/components/VideoStage'

export function Hero() {
  // Le bouton lecture du moniteur lance la même vidéo que la miniature
  const [playing, setPlaying] = useState(false)

  return (
    <section className="hero hero-grid" id="titre-section" aria-labelledby="titre" tabIndex={-1}>
      <div className="panel">
        <div className="ptabs">
          <span className="ptab">Contrôle des effets</span>
          <span className="ptab-r mono">Montage vidéo</span>
        </div>
        <div className="hero-text">
          <h1 id="titre">Monteur vidéo pour chaînes YouTube de divertissement</h1>
          <p className="hero-lead">
            Vidéos longues, vlogs, concepts et Shorts : découpe, rythme, sound design et sous-titres. Basé à Belfort, je
            travaille à distance.
          </p>
          <div className="actions">
            <a href="#contact" className="btn btn-primary">Me confier un montage</a>
            <a href="#longs" className="btn btn-secondary">Voir les montages</a>
          </div>
        </div>
      </div>

      <figure className="panel">
        <div className="ptabs">
          <span className="ptab">Moniteur de programme</span>
          <span className="ptab-r mono">{hero.channel}</span>
        </div>
        <div style={{ padding: '12px 12px 0' }}>
          <VideoStage
            videoId={hero.id}
            playerTitle={hero.playerTitle}
            orientation="h"
            round
            playing={playing}
            onPlay={() => setPlaying(true)}
            facadeId="hero-facade"
          >
            <img
              src={`https://i.ytimg.com/vi/${hero.id}/maxresdefault.jpg`}
              alt={hero.alt}
              width={1280}
              height={720}
              fetchPriority="high"
            />
            <span className="play mono">Lire · {hero.duration}</span>
          </VideoStage>
        </div>
        <div className="transport">
          <div className="scrub" aria-hidden="true">
            <div className="track" />
            <div className="done" />
            <div className="knob" />
          </div>
          <div className="transport-row">
            <span className="tc-cur mono" aria-hidden="true">00:00:00:00</span>
            <div className="mid">
              <button type="button" className="ibtn" aria-label={`Lire le montage sur ${hero.channel}`} onClick={() => setPlaying(true)}>
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M4 2l10 6-10 6z" fill="currentColor" />
                </svg>
              </button>
            </div>
            <span className="tc-end mono" aria-hidden="true">{hero.timecodeEnd}</span>
          </div>
        </div>
        <figcaption className="caption">
          <div className="caption-meta mono">
            <span className="channel">{hero.channel}</span>
            <span>{hero.duration}</span>
          </div>
          <h2>{hero.title}</h2>
          <p>{hero.description}</p>
        </figcaption>
      </figure>
    </section>
  )
}
