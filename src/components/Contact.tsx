import { useState } from 'react'
import { CopyButton } from '@/components/ui/copy-button'
import { EMAIL } from '@/data/site'

const SETTINGS = [
  ['Logiciels', 'Premiere Pro, After Effects'],
  ['Formats livrés', 'Au choix'],
  ['Envoi des rushs', 'Frame.io ou SwissTransfer'],
  ['Zone', 'Belfort, travail à distance'],
]

export function Contact() {
  const [error, setError] = useState('')

  return (
    <section id="contact" className="contact-grid" aria-labelledby="titre-contact" tabIndex={-1}>
      <div className="panel">
        <div className="ptabs">
          <span className="ptab">Exporter</span>
          <span className="ptab-r mono">Réponse sous 24 heures</span>
        </div>
        <div className="contact-body">
          <h2 id="titre-contact">Confier un montage</h2>
          <p className="contact-lead">
            Écris-moi par e-mail avec le lien de ta chaîne, le format, le volume par mois et le délai souhaité. Réponse
            sous 24 heures.
          </p>
          <p className="contact-lead">Voici mon adresse, clique dessus pour la copier :</p>
          <div className="actions">
            {/* Composant UI Stacks : copie, coche animée, repli si le presse-papiers est bloqué */}
            <CopyButton
              value={EMAIL}
              label={EMAIL}
              aria-label={`Copier l'adresse e-mail ${EMAIL}`}
              copiedLabel="Adresse copiée"
              variant="secondary"
              className="font-mono"
              onCopy={() => setError('')}
              onCopyError={() => setError(`Copie impossible ici : l'adresse est ${EMAIL}.`)}
            />
          </div>
          <span className="copy-status" role="status" aria-live="polite">{error}</span>
        </div>
      </div>

      <div className="panel">
        <div className="ptabs">
          <span className="ptab">Paramètres d'exportation</span>
        </div>
        <dl className="workflow">
          {SETTINGS.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>
                <div className="field">
                  <span>{value}</span>
                  <svg width="10" height="6" viewBox="0 0 10 6" fill="none" stroke="#9b9b9b" strokeWidth="1.5" aria-hidden="true">
                    <path d="M1 1l4 4 4-4" />
                  </svg>
                </div>
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}
