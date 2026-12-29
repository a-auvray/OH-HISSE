import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { api, ECRITURE } from '../api/client'
import { rendre } from '../test/rendu'
import { ContexteTheme, type ContexteThemeValeur } from '../themes/contexte'
import { Annonce } from './Annonce'
import { ranger, type Succes, trier } from './outils'
import { PageSucces } from './PageSucces'

const succes = (champs: Partial<Succes>): Succes => ({
  id: 'sl_premiere',
  nom: 'Première séance',
  description: 'Enregistrer une première séance.',
  categorie: 'streetlifting',
  rarete: 'commun',
  affichage: 'visible',
  marque: '1',
  obtenu_le: null,
  nouveau: false,
  valeur: null,
  seuil: null,
  ...champs,
})

const NIVEAU = { niveau: 4, titre: 'Mousse', experience: 400, debut: 324, suivant: 528 }
const RANGS = [
  {
    id: 'traction',
    nom: 'Traction lestée',
    rang: 'Confirmé',
    marche: 2,
    rapport: 0.25,
    prochain: 'Avancé',
    manque_kg: 20,
    meilleur_kg: 20,
    seuil: 0.5,
    poids_kg: 80,
  },
  {
    id: 'dips',
    nom: 'Dips lestés',
    rang: null,
    marche: 0,
    rapport: null,
    prochain: null,
    manque_kg: null,
    meilleur_kg: null,
    seuil: null,
    poids_kg: null,
  },
]

const json = (corps: unknown, status = 200) =>
  new Response(status === 204 ? null : JSON.stringify(corps), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })

function simuler(liste: Succes[]) {
  const recues: { chemin: string; methode: string; corps: unknown }[] = []
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (entree) => {
    const requete = entree as Request
    const chemin = new URL(requete.url).pathname
    const texte = await requete.clone().text()
    recues.push({ chemin, methode: requete.method, corps: texte ? JSON.parse(texte) : null })
    if (chemin === '/api/succes') {
      return json({
        succes: liste,
        obtenus: liste.filter((s) => s.obtenu_le).length,
        total: liste.length,
        niveau: NIVEAU,
        rangs: RANGS,
      })
    }
    return json(null, 204)
  })
  return recues
}

const SOIXANTE = succes({
  id: 'sl_traction_60',
  nom: 'Soixante au crochet',
  description: 'Une traction réussie avec 60 kg de lest.',
  rarete: 'mythique',
  marque: '+60',
  valeur: 38,
  seuil: 60,
})
const GAGNE = succes({ obtenu_le: '2026-12-07T10:00:00Z', nouveau: true })
const TEMPETE = succes({
  id: 'tr_tempete',
  nom: 'Essuyer une tempête !',
  categorie: 'secret',
  affichage: 'secret',
  obtenu_le: '2026-12-07T10:00:00Z',
  nouveau: true,
})

describe('la vitrine', () => {
  it('montre les obtenus d’abord, puis les plus proches du but, puis les mystères', () => {
    const masque = succes({ id: 'masque-3', nom: '???' })
    const loin = succes({ id: 'loin', valeur: 1, seuil: 100 })

    expect(trier([masque, loin, SOIXANTE, GAGNE]).map((s) => s.id)).toEqual([
      'sl_premiere',
      'sl_traction_60',
      'loin',
      'masque-3',
    ])
  })

  it('met à part ce qui est presque obtenu, une seule marche par échelle', () => {
    const barre = (kg: number) =>
      succes({ id: `barre-${kg}`, categorie: 'vie_courante', valeur: 77, seuil: kg })
    const loin = succes({ id: 'loin', valeur: 1, seuil: 100 })
    const masque = succes({ id: 'masque', nom: '???' })

    const { presque, obtenus, autres } = ranger([barre(90), masque, loin, barre(80), SOIXANTE, GAGNE])
    expect(presque.map((s) => s.id)).toEqual(['barre-80', 'sl_traction_60'])
    expect(obtenus.map((s) => s.id)).toEqual(['sl_premiere'])
    expect(autres.map((s) => s.id)).toEqual(['barre-90', 'loin', 'masque'])
  })

  it('ne montre que les noms, et lit la médaille touchée dans une seule fiche', async () => {
    simuler([GAGNE, SOIXANTE, succes({ id: 'cache', nom: '???', description: '' })])
    rendre(<PageSucces />)

    // D'abord la plus proche du but, avec tout ce qu'il faut pour y aller.
    const fiche = await screen.findByRole('region', { name: 'La médaille choisie' })
    expect(within(fiche).getByRole('heading', { name: 'Soixante au crochet' })).toBeInTheDocument()
    expect(fiche).toHaveTextContent('38 / 60')
    expect(fiche).toHaveTextContent('Mythique')
    expect(screen.queryByText('Enregistrer une première séance.')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /^Première séance/ }))
    expect(fiche).toHaveTextContent('Enregistrer une première séance.')
    expect(fiche).toHaveTextContent(/Commun, obtenu le 07\/12\/2026/)
    expect(fiche).not.toHaveTextContent('38 / 60')

    await userEvent.click(screen.getByRole('button', { name: /^\?\?\?/ }))
    expect(fiche).toHaveTextContent('Succès caché : à découvrir.')
  })

  it('se lit au clavier et aux lecteurs d’écran', async () => {
    simuler([GAGNE, SOIXANTE])
    rendre(<PageSucces />)

    const gagne = await screen.findByRole('button', { name: 'Première séance , obtenu' })
    expect(screen.getByRole('button', { name: 'Soixante au crochet , 38 sur 60' })).toHaveAttribute(
      'aria-current',
      'true',
    )
    act(() => gagne.focus())
    expect(gagne).toHaveAttribute('aria-current', 'true')
    expect(screen.getByRole('region', { name: 'La médaille choisie' })).toHaveTextContent('Commun')
  })

  it('donne le compte et filtre par catégorie, la fiche avec', async () => {
    simuler([GAGNE, SOIXANTE, succes({ id: 'ma', nom: 'Premier bain', categorie: 'marine' })])
    rendre(<PageSucces />)

    expect(await screen.findByText('1 sur 3')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Marine' }))
    expect(screen.getByRole('button', { name: /^Premier bain/ })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Premier bain' })).toBeInTheDocument()
    expect(screen.queryByText('Soixante au crochet')).not.toBeInTheDocument()
  })
})

describe('niveau et rangs', () => {
  it('dit ce qui manque pour la suite, et se retire des onglets qui ne les concernent pas', async () => {
    simuler([GAGNE])
    rendre(<PageSucces />)

    expect(await screen.findByText(/encore 128 pour le niveau 5/)).toBeInTheDocument()
    expect(screen.getByText('encore 20 kg')).toBeInTheDocument()
    expect(screen.getByText('À mesurer')).toBeInTheDocument()

    // Le calcul est replié, entier : le rang visé, d'où vient la charge, et ce qu'il manque.
    const calcul = screen.getByText(/Avancé à 0,5 × 80 kg = 40 kg/)
    expect(calcul).toHaveTextContent('Ton mieux : 20 kg. Il manque 20 kg')
    expect(calcul).not.toBeVisible()
    await userEvent.click(screen.getByText('Le calcul'))
    expect(calcul).toBeVisible()
    expect(screen.getByText('Une série lourde et une pesée suffisent.')).toBeVisible()

    await userEvent.click(screen.getByRole('button', { name: 'Marine' }))
    expect(screen.queryByText(/pour le niveau/)).not.toBeInTheDocument()
    expect(screen.queryByText('encore 20 kg')).not.toBeInTheDocument()
    expect(screen.queryByText('Le calcul')).not.toBeInTheDocument()
  })
})

describe('le niveau, au large', () => {
  const auLarge = () => {
    simuler([GAGNE])
    rendre(
      <ContexteTheme value={{ id: 'large', animation: 'immobile' } as ContexteThemeValeur}>
        <PageSucces />
      </ContexteTheme>,
    )
    return screen.findByRole('region', { name: 'Niveau' })
  }

  it('monté depuis la dernière visite, se repeint sous les yeux, une seule fois', async () => {
    localStorage.setItem('oh-hisse.niveau-vu.v1', '3')
    const niveau = await auLarge()
    // Aux lecteurs d’écran, le vrai niveau tout de suite ; à l’œil, l’ancien puis le nouveau.
    expect(within(niveau).getByText('4')).toBeInTheDocument()
    expect(within(niveau).getByText('3')).toBeInTheDocument()
    await waitFor(() => expect(within(niveau).queryByText('3')).not.toBeInTheDocument(), { timeout: 2000 })
    expect(localStorage.getItem('oh-hisse.niveau-vu.v1')).toBe('4')
  })

  it('à la première visite, est peint d’emblée', async () => {
    localStorage.clear()
    expect(within(await auLarge()).getAllByText('4')).toHaveLength(2)
  })
})

describe('l’annonce', () => {
  it('annonce un nouveau succès mais jamais la tempête, et le marque vu', async () => {
    const recues = simuler([GAGNE, TEMPETE])
    rendre(<Annonce />)

    const annonce = await screen.findByRole('status')
    expect(within(annonce).getByText('Nouveau succès')).toBeInTheDocument()
    expect(within(annonce).queryByText(/tempête/i)).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Fermer' }))
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(recues.at(-1)).toEqual({
      chemin: '/api/succes/vus',
      methode: 'POST',
      corps: { ids: ['sl_premiere'] },
    })
  })

  it('ne montre rien quand il n’y a rien de neuf', async () => {
    const recues = simuler([SOIXANTE])
    rendre(<Annonce />)

    await vi.waitFor(() => expect(recues).toHaveLength(1))
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })
})

describe('après un enregistrement', () => {
  it('signale une écriture réussie, pas une lecture ni une connexion', async () => {
    simuler([])
    const entendu = vi.fn()
    window.addEventListener(ECRITURE, entendu)
    try {
      await act(async () => {
        await api.GET('/api/succes')
        await api.POST('/api/succes/vus', { body: { ids: [] } })
        await api.POST('/api/auth/deconnexion')
      })
      expect(entendu).not.toHaveBeenCalled()

      await act(async () => {
        await api.POST('/api/admin/invitations')
      })
      expect(entendu).toHaveBeenCalledTimes(1)
    } finally {
      window.removeEventListener(ECRITURE, entendu)
    }
  })
})
