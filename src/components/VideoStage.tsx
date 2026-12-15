import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'

const ID_REGEX = /^[a-zA-Z0-9_-]{11}$/

interface VideoStageProps {
  /** Identifiant YouTube de la vidéo (11 caractères) */
  videoId: string
  /** Titre du lecteur pour les lecteurs d'écran */
  playerTitle: string
  /** Seconde de départ */
  start?: number
  /** h : 16:9, v : 9:16 (Shorts) */
  orientation: 'h' | 'v'
  round?: boolean
  /** Contenu de la façade : miniature, étiquette Lire, barre de couleur */
  children: ReactNode
  /** Lecture pilotée de l'extérieur (bouton du moniteur) */
  playing?: boolean
  onPlay?: () => void
  facadeId?: string
}

// Lecteur YouTube chargé uniquement au clic : avant, seule la miniature est affichée
export function VideoStage({ videoId, playerTitle, start = 0, orientation, round, children, playing, onPlay, facadeId }: VideoStageProps) {
  const [ownPlaying, setOwnPlaying] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const iframe = useRef<HTMLIFrameElement>(null)
  const isPlaying = (playing ?? ownPlaying) && ID_REGEX.test(videoId)

  useEffect(() => {
    if (isPlaying) iframe.current?.focus()
  }, [isPlaying])

  const play = () => {
    if (!ID_REGEX.test(videoId)) return
    setOwnPlaying(true)
    onPlay?.()
  }

  const className = `stage ${orientation}${round ? ' round' : ''}`
  if (!isPlaying) {
    return (
      <div className={className}>
        <button type="button" className="facade" id={facadeId} onClick={play}>
          {children}
        </button>
      </div>
    )
  }

  const src = `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0&start=${start}`
  return (
    <div className={className}>
      {!loaded && <div className="loading mono">Chargement…</div>}
      <iframe
        ref={iframe}
        src={src}
        title={playerTitle || 'Lecteur vidéo YouTube'}
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        allowFullScreen
        onLoad={() => setLoaded(true)}
      />
    </div>
  )
}

/** Barre de couleur sous la miniature, à la couleur de la chaîne */
export function ClipBar({ color }: { color: string }) {
  return <span className="clip-bar" style={{ '--pp-clip': color } as CSSProperties} />
}
