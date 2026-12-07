import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { ObjectifLu } from '../../../api/types'
import { isoLocal } from '../../../commun/format'
import { rendre } from '../../../test/rendu'
import { ObjectifsDrisses } from './Objectifs'

function objectif(surcharge: Partial<ObjectifLu> & Pick<ObjectifLu, 'id' | 'titre'>): ObjectifLu {
  return {
    type: 'max',
    exercice_id: 1,
    exercice: 'Tractions',
    valeur_cible_kg: 50,
    date_cible: '2027-03-15',
    principal: false,
    statut: 'en_cours',
    jours_restants: 112,
    blocs: [],
    progression: { e1rm_lest_kg: 41.5, le: '2026-11-21', pourcentage: 83, cible_atteinte: false },
    ...surcharge,
  }
}

const TRACTION = objectif({
  id: 1,
  titre: 'Traction +50 kg',
  principal: true,
  blocs: [{ id: 9, nom: 'Force' }],
})
const DIPS = objectif({
  id: 2,
  titre: 'Dips +70 kg',
  exercice_id: 2,
  exercice: 'Dips',
  valeur_cible_kg: 70,
  progression: { e1rm_lest_kg: 49.7, le: '2026-11-21', pourcentage: 71, cible_atteinte: false },
})
/** Le développé couché se compte en charge à la barre : jamais de « + », jamais de lest. */
const DEVELOPPE = objectif({
  id: 5,
  titre: 'Développé couché à 140 kg',
  exercice_id: 5,
  exercice: 'Développé couché',
  charge_externe: true,
  valeur_cible_kg: 140,
  progression: { e1rm_lest_kg: 121, le: '2026-11-21', pourcentage: 86, cible_atteinte: false },
})
const ATTEINT = objectif({ id: 3, titre: 'Muscle-up +10 kg', statut: 'atteint', valeur_cible_kg: 10 })
const DETENDU = objectif({ id: 4, titre: 'Squat +80 kg', statut: 'abandonne', valeur_cible_kg: 80 })

/** Quatre séances à une semaine d'écart, +0,5 kg par semaine, la dernière aujourd'hui : la pente réelle vaut +0,5. */
function seances() {
  return [21, 14, 7, 0].map((age, i) => {
    const jour = new Date()
    jour.setDate(jour.getDate() - age)
    return {
      seance_id: i + 1,
      date: isoLocal(jour),
      e1rm_lest_kg: 40 + i * 0.5,
      e1rm_total_kg: null,
      tonnage_kg: 0,
      series: 3,
      reps: 5,
      rpe_moyen: null,
      poids_du_corps_kg: null,
    }
  })
}

interface Appel {
  url: string
  methode: string
  corps: unknown
}

/** Un petit serveur en mémoire : les écritures changent ce que les lectures suivantes renvoient, comme la vraie API. */
function simuler(
  depart: ObjectifLu[],
  { evolutions = true, attente }: { evolutions?: boolean; attente?: Promise<void> } = {},
) {
  let objectifs = depart.map((o) => ({ ...o }))
  const appels: Appel[] = []
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (requete) => {
    const r = requete instanceof Request ? requete : new Request(String(requete))
    const corps: unknown =
      r.method === 'GET'
        ? null
        : await r
            .clone()
            .json()
            .catch(() => null)
    appels.push({ url: r.url, methode: r.method, corps })
    const id = Number(/\/objectifs\/(\d+)/.exec(r.url)?.[1])
    if (r.method === 'PATCH') {
      objectifs = objectifs.map((o) => (o.id === id ? { ...o, ...(corps as Pick<ObjectifLu, 'statut'>) } : o))
      return Response.json({})
    }
    if (r.method === 'PUT') {
      objectifs = objectifs.map((o) => ({ ...o, principal: o.id === id }))
      return Response.json({})
    }
    if (r.method === 'DELETE') {
      objectifs = objectifs.filter((o) => o.id !== id)
      return Response.json({})
    }
    if (r.method !== 'GET') return Response.json({})
    if (r.url.includes('/evolution/')) {
      await attente
      return Response.json(evolutions ? seances() : [])
    }
    if (r.url.includes('/exercices'))
      return Response.json([
        { id: 1, slug: 'traction', nom: 'Tractions', categorie: 'principal', charge_externe: false },
        { id: 2, slug: 'dips', nom: 'Dips', categorie: 'principal', charge_externe: false },
        { id: 5, slug: 'developpe', nom: 'Développé couché', categorie: 'principal', charge_externe: true },
        { id: 6, slug: 'gainage', nom: 'Gainage', categorie: 'renfo', charge_externe: false },
      ])
    return Response.json(objectifs)
  })
  return appels
}

const meter = (nom: string) => screen.getByRole('meter', { name: nom })

/** Les deux graduations écrites sur la courbe de la fiche : la base et la cible. */
const graduations = (fiche: HTMLElement) =>
  Array.from(fiche.querySelectorAll('figure svg text'), (t) => t.textContent)

beforeEach(() => {
  // jsdom n'a pas de canvas 2D : la sculpture se tait, ce que ces tests n'ont pas à regarder.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  document.documentElement.dataset.animations = 'immobile'
  localStorage.clear()
})

describe('Objectifs, variante Drisses de Gabo', () => {
  it('annonce le chargement', () => {
    simuler([TRACTION])
    rendre(<ObjectifsDrisses />)
    expect(screen.getByText('Les drisses se tendent…')).toBeInTheDocument()
  })

  it('met le principal en lecture, avec la décision du jour calculée', async () => {
    simuler([TRACTION, DIPS])
    rendre(<ObjectifsDrisses />)

    expect(await screen.findByRole('heading', { level: 2, name: 'Traction +50 kg' })).toBeInTheDocument()
    const fiche = screen.getByRole('region', { name: 'Objectif principal' })
    // (50 − 41,5) / 16 semaines, et la pente des quatre dernières semaines.
    await waitFor(() => expect(within(fiche).getByText('+0,53')).toBeInTheDocument())
    expect(within(fiche).getByText('+0,5')).toBeInTheDocument()
    expect(within(fiche).getByText('il faut')).toBeInTheDocument()
    expect(within(fiche).getByText('tu fais')).toBeInTheDocument()
    expect(within(fiche).getByText('En retard')).toBeInTheDocument()
    expect(within(fiche).getByText('J−112', { selector: 'strong' })).toBeInTheDocument()
    expect(within(fiche).getByRole('link', { name: 'Force' })).toHaveAttribute('href', '/streetlifting/blocs')
    expect(within(fiche).getByText('Tractions')).toBeInTheDocument()
  })

  it('dit « données insuffisantes » plutôt que de deviner une pente', async () => {
    simuler([TRACTION], { evolutions: false })
    rendre(<ObjectifsDrisses />)

    expect(await screen.findByText('pente : données insuffisantes', { selector: 'p' })).toBeInTheDocument()
    expect(screen.queryByText('En retard', { selector: 'span' })).not.toBeInTheDocument()
    expect(screen.queryByText('tu fais')).not.toBeInTheDocument()
  })

  it('porte la sculpture et une drisse par autre objectif, chacune avec tout son texte', async () => {
    simuler([TRACTION, DIPS])
    rendre(<ObjectifsDrisses />)
    await screen.findByRole('heading', { level: 2, name: 'Traction +50 kg' })

    const sculpture = meter('Traction +50 kg')
    expect(sculpture).toHaveAttribute('aria-valuemin', '0')
    expect(sculpture).toHaveAttribute('aria-valuemax', '50')
    expect(sculpture).toHaveAttribute('aria-valuenow', '41.5')
    expect(sculpture).toHaveAttribute('aria-valuetext', expect.stringContaining('83 %'))
    expect(sculpture).toHaveAttribute('tabindex', '0')

    const drisse = meter('Dips +70 kg')
    expect(drisse).toHaveAttribute('aria-valuemax', '70')
    expect(drisse).toHaveAttribute('aria-valuenow', '49.7')
    expect(drisse).toHaveAttribute('aria-valuetext', expect.stringContaining('71 %'))
    expect(drisse).toHaveAttribute('aria-valuetext', expect.stringContaining('+49,7 / 70 kg'))
    expect(drisse).toHaveAttribute('tabindex', '0')
    expect(screen.getByRole('button', { name: 'Dips +70 kg' })).toBeInTheDocument()
  })

  it('écrit la charge à la barre sans « + » ni « lest » pour un exercice à charge externe', async () => {
    simuler([
      { ...TRACTION, principal: false },
      { ...DEVELOPPE, principal: true },
    ])
    rendre(<ObjectifsDrisses />)

    const fiche = await screen.findByRole('region', { name: 'Objectif principal' })
    expect(
      within(fiche).getByRole('heading', { level: 2, name: 'Développé couché à 140 kg' }),
    ).toBeInTheDocument()
    expect(within(fiche).getByText('140 kg à la barre')).toBeInTheDocument()
    expect(within(fiche).getByText('140 kg', { selector: 'strong' })).toBeInTheDocument()
    expect(within(fiche).getByText('121 / 140 kg')).toBeInTheDocument()
    expect(within(fiche).getByText(/^121 kg \(le /)).toBeInTheDocument()
    expect(fiche).not.toHaveTextContent(/lest|\+140|\+121/)
    // La tête de mât et la graduation de la courbe disent la même charge, sans signe.
    expect(screen.getAllByText('140 kg').length).toBeGreaterThan(0)
    expect(screen.queryByText('+140 kg')).not.toBeInTheDocument()
    expect(meter('Développé couché à 140 kg')).toHaveAttribute(
      'aria-valuetext',
      expect.stringContaining('121 / 140 kg'),
    )
    expect(meter('Développé couché à 140 kg').getAttribute('aria-valuetext')).not.toContain('+121')
    // Une différence garde son signe, quelle que soit la charge.
    await waitFor(() => expect(within(fiche).getByText('+0,5')).toBeInTheDocument())
    expect(graduations(fiche)).toEqual(['0 kg', '140 kg'])
  })

  it('garde le lest pour un exercice au lest, dans la fiche comme dans la drisse', async () => {
    simuler([TRACTION, DIPS])
    rendre(<ObjectifsDrisses />)

    const fiche = await screen.findByRole('region', { name: 'Objectif principal' })
    expect(within(fiche).getByText('+50 kg de lest')).toBeInTheDocument()
    expect(within(fiche).getByText('+50 kg', { selector: 'strong' })).toBeInTheDocument()
    expect(within(fiche).getByText('+41,5 / 50 kg')).toBeInTheDocument()
    expect(within(fiche).getByText(/^\+41,5 kg \(le /)).toBeInTheDocument()
    expect(screen.getByText('+70 kg', { selector: 'p' })).toBeInTheDocument()
    await waitFor(() => expect(graduations(fiche)).toEqual(['0 kg', '+50 kg']))
  })

  it('écrit la drisse d’un exercice à charge externe sans « + »', async () => {
    simuler([TRACTION, DEVELOPPE])
    rendre(<ObjectifsDrisses />)
    await screen.findByRole('heading', { level: 2, name: 'Traction +50 kg' })

    const drisse = meter('Développé couché à 140 kg')
    expect(drisse).toHaveAttribute('aria-valuetext', expect.stringContaining('121 / 140 kg'))
    const colonne = drisse.closest('article')!
    expect(within(colonne).getByText('140 kg', { selector: 'p' })).toBeInTheDocument()
    expect(within(colonne).getByText(/86 % · 121 \/ 140 kg/)).toBeInTheDocument()
    expect(colonne).not.toHaveTextContent(/\+121|\+140|lest/)
    // La projection au rythme actuel est une charge (121 + 16 × 0,5), pas une différence : sans signe.
    await waitFor(() => expect(within(drisse).getByText('129')).toBeInTheDocument())
    expect(within(drisse).getByText('121')).toBeInTheDocument()
    expect(within(drisse).getByText(/^e1RM 121 kg · .* · pente \+0,5 kg\/sem$/)).toBeInTheDocument()
  })

  it('ouvre la fiche d’une drisse au clic', async () => {
    simuler([TRACTION, DIPS])
    rendre(<ObjectifsDrisses />)
    await screen.findByRole('heading', { level: 2, name: 'Traction +50 kg' })

    fireEvent.click(screen.getByRole('button', { name: 'Dips +70 kg' }))
    expect(screen.getByRole('heading', { level: 2, name: 'Dips +70 kg' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Objectif' })).toBeInTheDocument()
    // Le principal prend alors la place de la drisse.
    expect(screen.getByRole('button', { name: 'Traction +50 kg' })).toBeInTheDocument()
  })

  it('ouvre la fiche d’une drisse à Entrée, et n’y réagit pas à Espace (qui la pince)', async () => {
    simuler([TRACTION, DIPS])
    rendre(<ObjectifsDrisses />)
    await screen.findByRole('heading', { level: 2, name: 'Traction +50 kg' })

    fireEvent.keyDown(meter('Dips +70 kg'), { key: ' ' })
    expect(screen.getByRole('heading', { level: 2, name: 'Traction +50 kg' })).toBeInTheDocument()
    fireEvent.keyDown(meter('Dips +70 kg'), { key: 'Enter' })
    expect(screen.getByRole('heading', { level: 2, name: 'Dips +70 kg' })).toBeInTheDocument()
  })

  it('passe d’une drisse à l’autre avec les flèches', async () => {
    simuler([TRACTION, DIPS])
    rendre(<ObjectifsDrisses />)
    await screen.findByRole('heading', { level: 2, name: 'Traction +50 kg' })

    meter('Traction +50 kg').focus()
    fireEvent.keyDown(meter('Traction +50 kg'), { key: 'ArrowRight' })
    expect(meter('Dips +70 kg')).toHaveFocus()
    fireEvent.keyDown(meter('Dips +70 kg'), { key: 'ArrowLeft' })
    expect(meter('Traction +50 kg')).toHaveFocus()
  })

  it('marque l’objectif atteint et l’annonce', async () => {
    const appels = simuler([TRACTION, DIPS])
    rendre(<ObjectifsDrisses />)
    fireEvent.click(await screen.findByRole('button', { name: 'Marquer atteint' }))

    await waitFor(() =>
      expect(appels.some((a) => a.methode === 'PATCH' && a.url.includes('/1/statut'))).toBe(true),
    )
    expect(appels.find((a) => a.methode === 'PATCH')?.corps).toEqual({ statut: 'atteint' })
    expect(screen.getByText('Objectif verrouillé : Traction +50 kg')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Atteints/ })).toHaveAttribute('aria-selected', 'true')
  })

  it('abandonne un objectif et l’annonce détendu, d’où on peut le reprendre', async () => {
    const appels = simuler([TRACTION])
    rendre(<ObjectifsDrisses />)
    fireEvent.click(await screen.findByRole('button', { name: 'Abandonner' }))

    await waitFor(() => expect(appels.some((a) => a.methode === 'PATCH')).toBe(true))
    expect(appels.find((a) => a.methode === 'PATCH')?.corps).toEqual({ statut: 'abandonne' })
    expect(screen.getByText('Objectif détendu : Traction +50 kg')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Détendus/ })).toHaveAttribute('aria-selected', 'true')
    expect(await screen.findByRole('button', { name: 'Reprendre' })).toBeInTheDocument()
  })

  it('reprend un objectif détendu', async () => {
    const appels = simuler([DETENDU])
    rendre(<ObjectifsDrisses />)
    fireEvent.keyDown(document.body, { key: '3' })
    fireEvent.click(await screen.findByRole('button', { name: 'Reprendre' }))

    await waitFor(() => expect(appels.some((a) => a.methode === 'PATCH')).toBe(true))
    expect(appels.find((a) => a.methode === 'PATCH')?.corps).toEqual({ statut: 'en_cours' })
    expect(screen.getByText('Objectif repris : Squat +80 kg')).toBeInTheDocument()
  })

  it('met en avant un objectif secondaire', async () => {
    const appels = simuler([TRACTION, DIPS])
    rendre(<ObjectifsDrisses />)
    await screen.findByRole('heading', { level: 2, name: 'Traction +50 kg' })
    fireEvent.click(screen.getByRole('button', { name: 'Dips +70 kg' }))

    fireEvent.click(screen.getByRole('button', { name: 'Mettre en avant' }))
    await waitFor(() => expect(appels.some((a) => a.methode === 'PUT' && a.url.includes('/2'))).toBe(true))
    expect(appels.find((a) => a.methode === 'PUT')?.corps).toMatchObject({
      principal: true,
      titre: 'Dips +70 kg',
    })
    expect(screen.getByText('Objectif mis en avant : Dips +70 kg')).toBeInTheDocument()
    // Rechargé, il devient l'objectif principal.
    expect(await screen.findByRole('region', { name: 'Objectif principal' })).toBeInTheDocument()
  })

  it('supprime un objectif secondaire', async () => {
    const appels = simuler([TRACTION, DIPS])
    rendre(<ObjectifsDrisses />)
    await screen.findByRole('heading', { level: 2, name: 'Traction +50 kg' })
    fireEvent.click(screen.getByRole('button', { name: 'Dips +70 kg' }))

    fireEvent.click(screen.getByRole('button', { name: 'Supprimer' }))
    await waitFor(() => expect(appels.some((a) => a.methode === 'DELETE' && a.url.includes('/2'))).toBe(true))
    expect(screen.getByText('Objectif supprimé : Dips +70 kg')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('meter', { name: 'Dips +70 kg' })).not.toBeInTheDocument())
  })

  it('ne propose ni mise en avant ni suppression pour l’objectif principal', async () => {
    simuler([TRACTION])
    rendre(<ObjectifsDrisses />)
    await screen.findByRole('heading', { level: 2, name: 'Traction +50 kg' })

    expect(screen.queryByRole('button', { name: 'Mettre en avant' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Supprimer' })).not.toBeInTheDocument()
  })

  it('crée un objectif depuis le formulaire', async () => {
    const appels = simuler([TRACTION])
    rendre(<ObjectifsDrisses />)
    await screen.findByRole('heading', { level: 2, name: 'Traction +50 kg' })

    fireEvent.click(screen.getByRole('button', { name: 'Tendre une corde' }))
    expect(screen.getByRole('button', { name: 'Fermer' })).toHaveAttribute('aria-expanded', 'true')
    fireEvent.change(await screen.findByLabelText('Intitulé'), { target: { value: 'Muscle-up +10 kg' } })
    fireEvent.change(screen.getByLabelText(/Cible/), { target: { value: '10,5' } })
    fireEvent.change(screen.getByLabelText('Date cible'), { target: { value: '2027-06-01' } })
    fireEvent.click(screen.getByRole('button', { name: 'Fixer cet objectif' }))

    await waitFor(() =>
      expect(appels.some((a) => a.methode === 'POST' && a.url.endsWith('/api/objectifs'))).toBe(true),
    )
    expect(appels.find((a) => a.methode === 'POST')?.corps).toMatchObject({
      titre: 'Muscle-up +10 kg',
      valeur_cible_kg: 10.5,
      date_cible: '2027-06-01',
      type: 'max',
    })
    // Une fois créé, le formulaire se referme.
    await waitFor(() =>
      expect(screen.queryByRole('form', { name: 'Tendre une corde' })).not.toBeInTheDocument(),
    )
  })

  it('demande une cible en kg à la barre pour un exercice à charge externe, en lest sinon', async () => {
    simuler([TRACTION])
    rendre(<ObjectifsDrisses />)
    await screen.findByRole('heading', { level: 2, name: 'Traction +50 kg' })

    fireEvent.click(screen.getByRole('button', { name: 'Tendre une corde' }))
    const intitule = await screen.findByLabelText('Intitulé')
    // Par défaut le premier mouvement principal, au lest.
    expect(screen.getByLabelText('Cible (kg de lest)')).toHaveAttribute('placeholder', '55')
    expect(intitule).toHaveAttribute('placeholder', '55 kg de lest aux tractions')
    // Un exercice de renfo ne se vise pas : il n'est pas proposé.
    expect(screen.queryByRole('option', { name: 'Gainage' })).not.toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Mouvement'), { target: { value: '5' } })
    expect(screen.getByLabelText('Cible (kg à la barre)')).toHaveAttribute('placeholder', '140')
    expect(screen.queryByLabelText('Cible (kg de lest)')).not.toBeInTheDocument()
    expect(intitule).toHaveAttribute('placeholder', '140 kg au développé couché')
  })

  it('ouvre le formulaire avec la touche N, et ne change pas d’onglet depuis un champ de saisie', async () => {
    simuler([TRACTION, ATTEINT])
    rendre(<ObjectifsDrisses />)
    await screen.findByRole('heading', { level: 2, name: 'Traction +50 kg' })

    fireEvent.keyDown(document.body, { key: 'n' })
    const champ = await screen.findByLabelText('Intitulé')
    expect(champ).toHaveFocus()
    fireEvent.keyDown(champ, { key: '2' })
    expect(screen.getByRole('tab', { name: /En cours/ })).toHaveAttribute('aria-selected', 'true')
  })

  it('n’écrit pas la lettre N dans le champ que la touche N vient d’ouvrir', async () => {
    const user = userEvent.setup()
    simuler([TRACTION])
    rendre(<ObjectifsDrisses />)
    await screen.findByRole('heading', { level: 2, name: 'Traction +50 kg' })

    await user.keyboard('n')
    const champ = await screen.findByLabelText('Intitulé')
    expect(champ).toHaveFocus()
    expect(champ).toHaveValue('')
    // Une fois dans le champ, les lettres s'écrivent normalement.
    await user.keyboard('n')
    expect(champ).toHaveValue('n')
  })

  it('garde le focus sur la sculpture quand Entrée fait passer une drisse de la rangée à la fiche', async () => {
    simuler([TRACTION, DIPS])
    rendre(<ObjectifsDrisses />)
    await screen.findByRole('heading', { level: 2, name: 'Traction +50 kg' })

    meter('Dips +70 kg').focus()
    fireEvent.keyDown(meter('Dips +70 kg'), { key: 'Enter' })
    expect(screen.getByRole('heading', { level: 2, name: 'Dips +70 kg' })).toBeInTheDocument()
    expect(meter('Dips +70 kg')).toHaveFocus()
  })

  it('garde le focus sur la sculpture après un clic sur le nom d’une drisse, et après un changement de statut', async () => {
    simuler([TRACTION, DIPS])
    rendre(<ObjectifsDrisses />)
    await screen.findByRole('heading', { level: 2, name: 'Traction +50 kg' })

    fireEvent.click(screen.getByRole('button', { name: 'Dips +70 kg' }))
    expect(meter('Dips +70 kg')).toHaveFocus()

    screen.getByRole('button', { name: 'Abandonner' }).focus()
    fireEvent.click(screen.getByRole('button', { name: 'Abandonner' }))
    await screen.findByRole('button', { name: 'Reprendre' })
    expect(meter('Dips +70 kg')).toHaveFocus()
  })

  it('dit « calcul en cours » tant que l’historique n’est pas arrivé, sans prétendre qu’il manque', async () => {
    let ouvrir = () => {}
    const attente = new Promise<void>((resolu) => {
      ouvrir = resolu
    })
    simuler([TRACTION], { attente })
    rendre(<ObjectifsDrisses />)

    expect(await screen.findByText('pente : calcul en cours', { selector: 'p' })).toBeInTheDocument()
    expect(screen.queryByText('pente : données insuffisantes')).not.toBeInTheDocument()
    expect(meter('Traction +50 kg')).toHaveAttribute(
      'aria-valuetext',
      expect.stringContaining('pente : calcul en cours'),
    )

    ouvrir()
    expect(await screen.findByText('tu fais')).toBeInTheDocument()
    expect(screen.queryByText('pente : calcul en cours')).not.toBeInTheDocument()
  })

  it('ne retélécharge pas l’historique d’un mouvement déjà connu', async () => {
    const appels = simuler([TRACTION, DIPS])
    rendre(<ObjectifsDrisses />)
    await screen.findByRole('heading', { level: 2, name: 'Traction +50 kg' })
    await screen.findByText('tu fais')
    await waitFor(() => expect(meter('Dips +70 kg').getAttribute('aria-valuetext')).toContain('il faut'))

    fireEvent.click(screen.getByRole('button', { name: 'Dips +70 kg' }))
    fireEvent.click(screen.getByRole('button', { name: 'Traction +50 kg' }))
    await screen.findByRole('heading', { level: 2, name: 'Traction +50 kg' })

    const evolutions = appels.filter((a) => a.url.includes('/evolution/'))
    expect(evolutions).toHaveLength(2)
    expect(screen.queryByText('pente : données insuffisantes')).not.toBeInTheDocument()
  })

  it('invite à marquer atteint, sans pente à tenir, quand la cible est déjà atteinte', async () => {
    simuler([
      objectif({
        id: 1,
        titre: 'Traction +50 kg',
        principal: true,
        progression: { e1rm_lest_kg: 51, le: '2026-11-21', pourcentage: 102, cible_atteinte: true },
      }),
    ])
    rendre(<ObjectifsDrisses />)

    const fiche = await screen.findByRole('region', { name: 'Objectif principal' })
    expect(
      await within(fiche).findByText('Cible atteinte : tu peux marquer l’objectif atteint.'),
    ).toBeInTheDocument()
    // L'historique est arrivé : la décision reste la même, sans « il faut +0 kg/sem ».
    await waitFor(() => expect(screen.queryByText('pente : calcul en cours')).not.toBeInTheDocument())
    expect(within(fiche).queryByText('il faut')).not.toBeInTheDocument()
    expect(within(fiche).queryByText('tu fais')).not.toBeInTheDocument()
    expect(within(fiche).queryByText(/d’avance/)).not.toBeInTheDocument()
    expect(within(fiche).getByRole('button', { name: 'Marquer atteint' })).toBeInTheDocument()
  })

  it('range les objectifs dans trois onglets, aux touches 1 à 3', async () => {
    simuler([TRACTION, ATTEINT, DETENDU])
    rendre(<ObjectifsDrisses />)
    await screen.findByRole('heading', { level: 2, name: 'Traction +50 kg' })

    fireEvent.keyDown(document.body, { key: '2' })
    expect(await screen.findByRole('heading', { level: 2, name: 'Muscle-up +10 kg' })).toBeInTheDocument()
    expect(screen.getByText('Verrouillé', { selector: 'span' })).toBeInTheDocument()

    fireEvent.keyDown(document.body, { key: '3' })
    expect(await screen.findByRole('heading', { level: 2, name: 'Squat +80 kg' })).toBeInTheDocument()
    expect(screen.getByText('Détendu', { selector: 'span' })).toBeInTheDocument()

    fireEvent.keyDown(document.body, { key: '1' })
    expect(await screen.findByRole('heading', { level: 2, name: 'Traction +50 kg' })).toBeInTheDocument()
  })

  it('se déplace dans les onglets avec les flèches', async () => {
    simuler([TRACTION, ATTEINT])
    rendre(<ObjectifsDrisses />)
    await screen.findByRole('heading', { level: 2, name: 'Traction +50 kg' })

    fireEvent.keyDown(screen.getByRole('tab', { name: /En cours/ }), { key: 'ArrowDown' })
    expect(screen.getByRole('tab', { name: /Atteints/ })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tabpanel')).toHaveAttribute('aria-labelledby', 'drisses-onglet-atteints')
  })

  it('invite à tendre une première corde quand il n’y a rien', async () => {
    simuler([])
    rendre(<ObjectifsDrisses />)

    expect(await screen.findByRole('heading', { level: 2, name: 'Aucune corde tendue.' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Créer mon premier objectif' }))
    expect(await screen.findByLabelText('Intitulé')).toBeInTheDocument()
    // Le premier objectif est d'office le principal.
    expect(screen.getByRole('checkbox', { name: /Objectif principal/ })).toBeChecked()
  })

  it('dit ce que contient un onglet vide', async () => {
    simuler([TRACTION])
    rendre(<ObjectifsDrisses />)
    await screen.findByRole('heading', { level: 2, name: 'Traction +50 kg' })

    fireEvent.keyDown(document.body, { key: '2' })
    expect(await screen.findByText(/Aucun objectif atteint/)).toBeInTheDocument()
    fireEvent.keyDown(document.body, { key: '3' })
    expect(await screen.findByText(/Aucun objectif détendu/)).toBeInTheDocument()
  })

  it('affiche l’erreur du serveur en alerte', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      Response.json({ detail: 'Service indisponible.' }, { status: 500 }),
    )
    rendre(<ObjectifsDrisses />)

    expect(await screen.findByRole('alert')).toHaveTextContent('Service indisponible.')
    expect(screen.queryByRole('heading', { name: 'Aucune corde tendue.' })).not.toBeInTheDocument()
  })

  it.each(['cinema', 'sobre', 'immobile'])('reste complète en animation « %s »', async (niveau) => {
    document.documentElement.dataset.animations = niveau
    simuler([TRACTION, DIPS])
    rendre(<ObjectifsDrisses />)

    expect(await screen.findByRole('heading', { level: 2, name: 'Traction +50 kg' })).toBeInTheDocument()
    expect(meter('Dips +70 kg')).toBeInTheDocument()
    // Les décors sont cachés des lecteurs d'écran : l'information est en texte.
    const decors = document.querySelectorAll('canvas, svg')
    expect(decors.length).toBeGreaterThan(0)
    for (const decor of decors) expect(decor).toHaveAttribute('aria-hidden', 'true')
  })
})
