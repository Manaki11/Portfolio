import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@/styles/not-found.css'
import { SITE_URL } from '@/data/site'

function NotFound() {
  return (
    <main>
      <span className="code">404</span>
      <h1>Cette page n'existe pas</h1>
      <p>Le lien est peut-être incomplet, ou la page a été déplacée.</p>
      <a href={SITE_URL}>Retour au portfolio</a>
    </main>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <NotFound />
  </StrictMode>,
)
