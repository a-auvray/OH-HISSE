import { Route, Routes } from 'react-router'

import { ONGLETS } from '../../../espaces/objectifs/onglets'
import { Blocs } from '../../../espaces/streetlifting/Blocs'
import { Vue } from '../../../variantes/Vue'
import { Coque } from '../Coque'
import { ObjectifsPapier } from '../objectifs/Objectifs'

/** Objectifs en Papier : des drisses qu'on hisse vers leur cible, et les blocs qui y mènent. */
export function EspaceObjectifsPapier() {
  return (
    <Coque espace="objectifs" titre="Objectifs" onglets={ONGLETS}>
      <Routes>
        <Route index element={<Vue espace="objectifs" nom="Objectifs" parDefaut={ObjectifsPapier} />} />
        <Route path="blocs" element={<Blocs />} />
      </Routes>
    </Coque>
  )
}
