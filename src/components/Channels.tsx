import type { CSSProperties } from 'react'
import channels from '@/data/channels.json'

// Les nombres d'abonnés de channels.json sont mis à jour chaque jour par .github/workflows/abonnes.yml
export function Channels() {
  return (
    <section id="chaines" className="panel" aria-labelledby="titre-chaines" tabIndex={-1}>
      <div className="ptabs">
        <h2 className="ptab" id="titre-chaines">Projet : Chaînes</h2>
        <span className="ptab-r">Les créateurs pour qui j'ai monté.</span>
      </div>
      <div className="bin-info mono">{channels.length} éléments</div>
      <div className="row row-head" aria-hidden="true">
        <span />
        <span>Nom</span>
        <span>Identifiant</span>
        <span>Abonnés</span>
        <span />
      </div>
      <ul className="channels">
        {channels.map((channel) => (
          <li key={channel.handle}>
            <a className="row" href={channel.url} target="_blank" rel="noopener noreferrer">
              <img
                className="avatar"
                src={`${import.meta.env.BASE_URL}avatars/${channel.avatar}`}
                alt=""
                width={24}
                height={24}
                loading="lazy"
                style={{ '--pp-ring': channel.color } as CSSProperties}
              />
              <span className="ch-name">{channel.name}</span>
              <span className="ch-handle mono">@{channel.handle}</span>
              <span className="ch-subs mono">{channel.subs}</span>
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="#8c8c8c" strokeWidth="1.5" aria-hidden="true">
                <path d="M5 2h7v7M12 2L3 11" />
              </svg>
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}
