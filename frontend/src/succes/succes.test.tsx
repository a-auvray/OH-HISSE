import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { api, ECRITURE } from '../api/client'
import { rendre } from '../test/rendu'
import { ContexteTheme, type ContexteThemeValeur } from '../themes/contexte'
import { Annonce } from './Annonce'
import { type Succes, trier } from './outils'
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

  it('donne la rareté en toutes lettres, la progression et le compte, et filtre par catégorie', async () => {
    simuler([GAGNE, SOIXANTE, succes({ id: 'ma', nom: 'Premier bain', categorie: 'marine' })])
    rendre(<PageSucces />)

    expect(await screen.findByText('1 sur 3')).toBeInTheDocument()
    expect(screen.getByText('Mythique')).toBeInTheDocument()
    expect(screen.getByText('38 / 60')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Marine' }))
    expect(screen.getByRole('heading', { name: 'Premier bain' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Soixante au crochet' })).not.toBeInTheDocument()
  })
})

describe('niveau et rangs', () => {
  it('dit ce qui manque pour la suite, et se retire des onglets qui ne les concernent pas', async () => {
    simuler([GAGNE])
    rendre(<PageSucces />)

    expect(await screen.findByText(/encore 128 pour le niveau 5/)).toBeInTheDocument()
    expect(screen.getByText('Encore 20 kg pour Avancé.')).toBeInTheDocument()
    expect(screen.getByText(/Avancé à 0,5 × 80 kg = 40 kg/)).toBeInTheDocument()
    expect(screen.getByText('Pas encore mesuré')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Marine' }))
    expect(screen.queryByText(/pour le niveau/)).not.toBeInTheDocument()
    expect(screen.queryByText('Encore 20 kg pour Avancé.')).not.toBeInTheDocument()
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
