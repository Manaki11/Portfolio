import { EMAIL } from '@/data/site'

// Mentions légales : texte identique à la version statique du site
export function Footer() {
  return (
    <footer>
      <div className="statusbar">
        <span>Marko Peric, monteur vidéo, entrepreneur individuel</span>
        <details>
          <summary>Mentions légales et confidentialité</summary>
          <div className="legal">
            <p>
              <strong>Éditeur :</strong> Marko Peric, entrepreneur individuel (EI), SIRET 105 957 450 00015, 11 rue des
              Glacis, 90000 Belfort, France. Téléphone : 07 50 51 15 02. Contact : markop@laposte.net. Directeur de la
              publication : Marko Peric.
            </p>
            <p>
              <strong>Hébergeur :</strong> GitHub, Inc., 88 Colin P Kelly Jr St, San Francisco, CA 94107, États-Unis, +1
              877 448 4820.
            </p>
            <p>
              <strong>Cookies et mesure d'audience :</strong> ce site ne dépose aucun cookie et n'utilise aucun outil de
              mesure d'audience.
            </p>
            <p>
              <strong>Services tiers :</strong> les polices de caractères sont chargées depuis Google Fonts, ce qui
              transmet votre adresse IP à Google. Les vidéos sont hébergées par YouTube (domaine youtube-nocookie.com) et
              ne se chargent que lorsque vous cliquez sur « Lire » ; YouTube traite alors des données selon sa propre
              politique de confidentialité.
            </p>
            <p>
              <strong>Vos messages :</strong> si vous m'écrivez, votre adresse e-mail et votre message servent uniquement
              à répondre à votre demande. Vous pouvez demander leur suppression à tout moment à la même adresse.
            </p>
          </div>
        </details>
        <span className="links">
          <a className="mono" href={`mailto:${EMAIL}`} style={{ color: 'var(--pp-accent-text)' }}>
            {EMAIL}
          </a>
        </span>
      </div>
    </footer>
  )
}
