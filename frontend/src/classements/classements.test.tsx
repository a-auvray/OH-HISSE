import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { rendre } from '../test/rendu'
import { PageClassements } from './PageClassements'

const json = (corps: unknown, status = 200) =>
  new Response(status === 204 ? null : JSON.stringify(corps), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })

const CERCLE = {
  id: 3,
  nom: 'Les potes',
  code: 'ABCDEFGH23',
  membres: 2,
  partage: { streetlifting: true, marine: true },
}
const ligne = (rang: number, nom: string, valeur: number, moi = false) => ({
  rang,
  nom,
  titre: 'Matelot · niveau 6',
  valeur,
  moi,
})
const TABLEAUX = {
  saison: '2026-T4',
  force: [ligne(1, 'Léa', 91.5), ligne(2, 'Antoine', 71.4, true)],
  progression: [ligne(1, 'Antoine', 8, true)],
  semaines_en_mer: [],
  km: [],
  mon_calcul: {
    exposant: 0.67,
    poids_reference_kg: 75,
    mouvements_comptes: 2,
    mouvements: [
      { nom: 'Traction lestée', charge_kg: 40, poids_kg: 80, seuil_elite: 0.75, points: 71.4, compte: true },
    ],
    base: 66.1,
    seances: 4,
    seances_minimum: 3,
  },
}

function simuler(cercles: unknown[]) {
  const recues: { chemin: string; methode: string; corps: unknown }[] = []
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (entree) => {
    const requete = entree as Request
    const chemin = new URL(requete.url).pathname
    const texte = await requete.clone().text()
    recues.push({ chemin, methode: requete.method, corps: texte ? JSON.parse(texte) : null })
    if (chemin === '/api/cercles' && requete.method === 'GET') return json(cercles)
    if (chemin === '/api/cercles/3/classements') return json(TABLEAUX)
    if (chemin === '/api/cercles/rejoindre') return json({ detail: 'Aucun cercle avec ce code.' }, 404)
    if (requete.method === 'DELETE') return json(null, 204)
    return json(CERCLE, requete.method === 'POST' ? 201 : 200)
  })
  return recues
}

describe('les classements', () => {
  it('classe les membres, me désigne, et refait mon calcul sous mes yeux', async () => {
    simuler([CERCLE])
    rendre(<PageClassements />)

    const force = await screen.findByRole('region', { name: 'Force' })
    expect(
      within(force)
        .getAllByRole('listitem')
        .map((l) => l.textContent),
    ).toEqual([expect.stringContaining('Léa'), expect.stringContaining('Antoine (toi)')])
    // Mon score se lit d'emblée ; le calcul entier est dessous.
    expect(screen.getByText(/^[\d,]+ points$/)).toBeVisible()
    expect(screen.getByText(/Score/)).not.toBeVisible()
    await userEvent.click(screen.getByText('Mon calcul de force'))
    const calcul = screen.getByRole('region', { name: 'Mon calcul' })
    expect(calcul).toBeVisible()
    expect(calcul).toHaveTextContent('100 × (40 kg ÷ 800,67) ÷ (0,75 × 750,33)')
    expect(calcul).toHaveTextContent('Score : 71,4 = 71,4')
    expect(calcul).toHaveTextContent('choix de jeu')
  })

  it('sans cercle, propose d’en créer un ou d’en rejoindre un, et dit ce qui se verra', async () => {
    const recues = simuler([])
    rendre(<PageClassements />)

    expect(await screen.findByText(/Crée le tien/)).toBeInTheDocument()
    expect(screen.getByText(/Jamais ton poids/)).toBeInTheDocument()

    await userEvent.type(screen.getByLabelText('Code reçu'), 'FAUXCODE')
    await userEvent.click(screen.getByRole('button', { name: 'Rejoindre' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Aucun cercle')
    expect(recues.at(-1)?.corps).toEqual({ code: 'FAUXCODE' })
  })

  it('avec un cercle, garde le code en vue et replie les portes d’entrée', async () => {
    simuler([CERCLE])
    rendre(<PageClassements />)

    expect(await screen.findByText(/membres?, code /)).toBeVisible()
    expect(screen.getByLabelText('Nom du cercle')).not.toBeVisible()
    await userEvent.click(screen.getByText('Créer un autre cercle'))
    expect(screen.getByLabelText('Nom du cercle')).toBeVisible()
    expect(screen.getByLabelText('Code reçu')).not.toBeVisible()
  })

  it('ne quitte un cercle qu’après confirmation', async () => {
    const recues = simuler([CERCLE])
    rendre(<PageClassements />)

    await userEvent.click(await screen.findByText('Les potes'))
    await userEvent.click(screen.getByRole('button', { name: 'Quitter ce cercle' }))
    expect(recues.some((r) => r.methode === 'DELETE')).toBe(false)

    await userEvent.click(screen.getByRole('button', { name: 'Oui, quitter Les potes' }))
    expect(recues.some((r) => r.methode === 'DELETE' && r.chemin === '/api/cercles/3/moi')).toBe(true)
  })
})
