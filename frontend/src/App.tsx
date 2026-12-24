import { MotionConfig } from 'motion/react'
import { lazy, Suspense } from 'react'
import { useLocation } from 'react-router'

import { Connexion } from './accueil/Connexion'
import { BandeauDemo } from './commun/BandeauDemo'
import { Navigation } from './navigation/Navigation'
import { useSession } from './session/contexte'
import { useTheme } from './themes/contexte'
import { Selecteur } from './themes/Selecteur'

// Chargées seulement quand on les ouvre : rien de plus au démarrage.
const LienAcces = lazy(() => import('./compte/LienAcces').then((m) => ({ default: m.LienAcces })))
const PageCompte = lazy(() => import('./compte/PageCompte').then((m) => ({ default: m.PageCompte })))
const PageSucces = lazy(() => import('./succes/PageSucces').then((m) => ({ default: m.PageSucces })))
const Annonce = lazy(() => import('./succes/Annonce').then((m) => ({ default: m.Annonce })))
const PageRappels = lazy(() => import('./rappels/PageRappels').then((m) => ({ default: m.PageRappels })))
const Rappel = lazy(() => import('./rappels/Rappel').then((m) => ({ default: m.Rappel })))
const Trophee = lazy(() => import('./succes/Trophee').then((m) => ({ default: m.Trophee })))
const PageClassements = lazy(() =>
  import('./classements/PageClassements').then((m) => ({ default: m.PageClassements })),
)

/** Les adresses ouvertes par un lien à usage unique, avec ou sans session. */
const LIENS = { '/invitation': 'invitation', '/mot-de-passe': 'reinitialisation' } as const

export function App() {
  const { etat } = useSession()
  const { animation, theme } = useTheme()
  const { pathname } = useLocation()
  const usage = LIENS[pathname as keyof typeof LIENS] as (typeof LIENS)[keyof typeof LIENS] | undefined

  if (usage) {
    return (
      <Suspense fallback={null}>
        <LienAcces usage={usage} />
      </Suspense>
    )
  }

  return (
    // Les animations font partie de l'identité de l'appli : elles restent actives même si le
    // système demande de les réduire (décision du 18/11/2026, note 13 du CDC). Seul le réglage
    // « Immobile » des thèmes les coupe.
    <MotionConfig reducedMotion={animation === 'immobile' ? 'always' : 'never'}>
      {etat.statut === 'anonyme' && <Connexion />}
      {etat.statut === 'connecte' && pathname === '/compte' && !etat.utilisateur.est_demo && (
        <Suspense fallback={null}>
          <PageCompte utilisateur={etat.utilisateur} Coque={theme?.Coque} />
        </Suspense>
      )}
      {etat.statut === 'connecte' && pathname === '/succes' && (
        <Suspense fallback={null}>
          <PageSucces Coque={theme?.Coque} amis={!etat.utilisateur.est_demo} />
        </Suspense>
      )}
      {etat.statut === 'connecte' && pathname === '/classements' && !etat.utilisateur.est_demo && (
        <Suspense fallback={null}>
          <PageClassements Coque={theme?.Coque} />
        </Suspense>
      )}
      {etat.statut === 'connecte' && pathname === '/rappels' && !etat.utilisateur.est_demo && (
        <Suspense fallback={null}>
          <PageRappels Coque={theme?.Coque} />
        </Suspense>
      )}
      {etat.statut === 'connecte' &&
        pathname !== '/succes' &&
        (pathname !== '/rappels' || etat.utilisateur.est_demo) &&
        (pathname !== '/classements' || etat.utilisateur.est_demo) &&
        (pathname !== '/compte' || etat.utilisateur.est_demo) && (
          <>
            <Navigation />
            <Selecteur compte={!etat.utilisateur.est_demo} />
            <Suspense fallback={null}>
              <Trophee />
              <Annonce />
            </Suspense>
            {etat.utilisateur.est_demo && <BandeauDemo utilisateur={etat.utilisateur} />}
          </>
        )}
      {etat.statut === 'connecte' && !etat.utilisateur.est_demo && (
        <Suspense fallback={null}>
          <Rappel />
        </Suspense>
      )}
    </MotionConfig>
  )
}
