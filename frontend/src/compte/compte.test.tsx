import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { MOI, rendre } from '../test/rendu'
import { useNonEnregistre } from '../themes/large/accueil/useNonEnregistre'
import { LienAcces } from './LienAcces'
import { PageCompte } from './PageCompte'

const JETON = 'j'.repeat(43)
const json = (corps: unknown, status = 200) =>
  new Response(status === 204 ? null : JSON.stringify(corps), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })

/** Les requêtes reçues, et une réponse par adresse. */
function simulerApi(reponses: Record<string, () => Response>) {
  const recues: { chemin: string; corps: unknown }[] = []
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (entree) => {
    const requete = entree as Request
    const chemin = new URL(requete.url).pathname
    const texte = await requete.clone().text()
    recues.push({ chemin, corps: texte ? JSON.parse(texte) : null })
    return (reponses[chemin] ?? (() => json({ detail: 'inattendu' }, 500)))()
  })
  return recues
}

async function remplirInscription(motDePasse: string, confirmation = motDePasse) {
  await userEvent.type(await screen.findByLabelText('Nom affiché'), 'Le pote')
  await userEvent.type(screen.getByLabelText('Email'), 'pote@oh-hisse.fr')
  await userEvent.type(screen.getByLabelText(/^Mot de passe/), motDePasse)
  await userEvent.type(screen.getByLabelText('Confirmation'), confirmation)
  await userEvent.click(screen.getByRole('button', { name: 'Créer mon compte' }))
}

describe('lien d’invitation', () => {
  beforeEach(() => {
    window.location.hash = JETON
  })
  afterEach(() => {
    window.location.hash = ''
  })

  it('crée le compte avec le jeton du lien puis ouvre l’application', async () => {
    const recues = simulerApi({
      '/api/auth/lien': () => json(null, 204),
      '/api/auth/inscription': () => json(MOI, 201),
    })
    const entrer = vi.fn()
    rendre(<LienAcces usage="invitation" entrer={entrer} />, { etat: { statut: 'anonyme' } })

    await remplirInscription('une-phrase-bien-longue')

    expect(recues.at(-1)).toEqual({
      chemin: '/api/auth/inscription',
      corps: {
        jeton: JETON,
        email: 'pote@oh-hisse.fr',
        nom_affiche: 'Le pote',
        mot_de_passe: 'une-phrase-bien-longue',
      },
    })
    expect(entrer).toHaveBeenCalled()
  })

  it('refuse deux mots de passe différents sans rien envoyer', async () => {
    const recues = simulerApi({ '/api/auth/lien': () => json(null, 204) })
    rendre(<LienAcces usage="invitation" entrer={vi.fn()} />, { etat: { statut: 'anonyme' } })

    await remplirInscription('une-phrase-bien-longue', 'une-phrase-bien-longuf')

    expect(screen.getByRole('alert')).toHaveTextContent('diffèrent')
    expect(recues.map((r) => r.chemin)).toEqual(['/api/auth/lien'])
  })

  it('dit qu’un lien déjà utilisé ne vaut plus rien, sans montrer de formulaire', async () => {
    simulerApi({ '/api/auth/lien': () => json({ detail: 'Ce lien n’est plus valable.' }, 404) })
    rendre(<LienAcces usage="invitation" />, { etat: { statut: 'anonyme' } })

    expect(await screen.findByRole('alert')).toHaveTextContent('plus valable')
    expect(screen.queryByLabelText('Email')).not.toBeInTheDocument()
  })

  it('repère un lien tronqué sans interroger le serveur', async () => {
    window.location.hash = 'abc'
    const recues = simulerApi({})
    rendre(<LienAcces usage="invitation" />, { etat: { statut: 'anonyme' } })

    expect(screen.getByRole('alert')).toHaveTextContent('incomplet')
    expect(recues).toEqual([])
  })
})

describe('page « Mon compte »', () => {
  it('un compte ordinaire n’a pas la section des invitations', () => {
    simulerApi({})
    rendre(<PageCompte utilisateur={MOI} />)

    expect(screen.queryByRole('heading', { name: 'Mes potes' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Supprimer mon compte' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Télécharger mes données' })).toHaveAttribute(
      'href',
      expect.stringContaining('/api/compte/export'),
    )
  })

  it('l’administrateur crée un lien d’invitation complet, et ne peut pas se supprimer', async () => {
    simulerApi({
      '/api/admin/comptes': () => json([]),
      '/api/admin/invitations': () => json({ jeton: JETON, expire_le: '2026-12-14T10:00:00Z' }, 201),
    })
    rendre(<PageCompte utilisateur={{ ...MOI, est_admin: true }} />)

    await userEvent.click(screen.getByText('Mes potes'))
    await userEvent.click(screen.getByRole('button', { name: 'Créer un lien d’invitation' }))

    expect(await screen.findByRole('status')).toHaveTextContent(`/invitation#${JETON}`)
    expect(screen.queryByRole('heading', { name: 'Supprimer mon compte' })).not.toBeInTheDocument()
  })

  it('montre chaque réglage sur une ligne, avec sa valeur, et rien de plus', async () => {
    simulerApi({
      '/api/admin/comptes': () => json([MOI, { ...MOI, id: 2 }]),
      '/api/rappels/reglages': () => json({ saisie: true, seance: true, bilan: false }),
    })
    rendre(<PageCompte utilisateur={{ ...MOI, est_admin: true, taille_cm: 178 }} />)

    const ligne = (titre: string) => screen.getByRole('heading', { name: titre }).parentElement
    expect(ligne('Mon gabarit')).toHaveTextContent('178 cm')
    expect(ligne('Rangs de force')).toHaveTextContent('repères hommes')
    await waitFor(() => expect(ligne('Mes potes')).toHaveTextContent('1 pote'))
    await waitFor(() => expect(screen.getByRole('link', { name: /Rappels/ })).toHaveTextContent('2 actifs'))
    expect(screen.getByRole('link', { name: /Rappels/ })).toHaveAttribute('href', '/rappels')
    // Le formulaire attend qu'on touche la ligne.
    expect(screen.getByLabelText('Mot de passe actuel')).not.toBeVisible()
    await userEvent.click(screen.getByText('Mot de passe'))
    expect(screen.getByLabelText('Mot de passe actuel')).toBeVisible()
  })

  it('une ligne refermée garde ce qu’on y a écrit, et le dit', async () => {
    const recues = simulerApi({ '/api/compte/preferences': () => json(null, 204) })
    rendre(<PageCompte utilisateur={MOI} />)

    const titre = screen.getByText('Mon gabarit')
    await userEvent.click(titre)
    await userEvent.type(screen.getByLabelText('Taille (cm)'), '181')
    await userEvent.click(titre)
    expect(screen.getByLabelText('Taille (cm)')).not.toBeVisible()
    expect(screen.getByLabelText('Taille (cm)')).toHaveValue(181)
    expect(screen.getByText('pas encore enregistré')).toBeVisible()

    await userEvent.click(titre)
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer ma taille' }))
    expect(await screen.findByText('Taille enregistrée.')).toBeVisible()
    expect(recues.at(-1)?.corps).toEqual({ reperes_femmes: false, taille_cm: 181 })
    expect(screen.queryByText('pas encore enregistré')).not.toBeInTheDocument()
    expect(screen.getByText('181 cm')).toBeVisible()
  })

  it('la retenue du Large voit encore ce qui est écrit dans une ligne refermée', async () => {
    simulerApi({ '/api/compte/preferences': () => json(null, 204) })
    let reste = () => false
    function Coque() {
      const retenue = useNonEnregistre()
      reste = retenue.reste
      return (
        <div onFocus={retenue.noter}>
          <PageCompte utilisateur={MOI} />
        </div>
      )
    }
    rendre(<Coque />)

    await userEvent.click(screen.getByText('Mon gabarit'))
    await userEvent.type(screen.getByLabelText('Taille (cm)'), '181')
    await userEvent.click(screen.getByText('Mon gabarit'))
    expect(reste()).toBe(true)

    await userEvent.click(screen.getByText('Mon gabarit'))
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer ma taille' }))
    await screen.findByText('Taille enregistrée.')
    expect(reste()).toBe(false)
  })

  it('le lien « Donne ta taille » ouvre la bonne ligne', () => {
    simulerApi({})
    rendre(<PageCompte utilisateur={MOI} />, { adresse: '/compte#gabarit' })
    expect(screen.getByLabelText('Taille (cm)')).toBeVisible()
  })

  it('les lignes s’ouvrent une à la fois', () => {
    simulerApi({})
    rendre(<PageCompte utilisateur={MOI} />)
    // Le navigateur referme lui-même les dépliants du même nom.
    const noms = [...document.querySelectorAll('details')].map((d) => d.getAttribute('name'))
    expect(noms.length).toBeGreaterThan(4)
    expect(new Set(noms)).toEqual(new Set(['compte']))
  })

  it('la suppression exige d’avoir coché la case', async () => {
    simulerApi({})
    rendre(<PageCompte utilisateur={MOI} />)

    await userEvent.click(screen.getByText('Supprimer mon compte'))
    expect(screen.getByRole('button', { name: 'Supprimer définitivement' })).toBeDisabled()
  })
})
