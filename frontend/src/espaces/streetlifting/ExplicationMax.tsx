/** Ce que veulent dire les chiffres de l'analyse, en une phrase, dans tous les thèmes. */
export function ExplicationMax({ externe }: { externe: boolean }) {
  return (
    <p className="explication-max">
      Le <strong>max estimé</strong> est la charge que tu soulèverais une seule fois, calculée d’après tes
      séries notées en effort (RPE).{' '}
      {externe
        ? '« 100 kg » : la charge sur la barre.'
        : '« +20 kg » : 20 kg de lest accrochés, en plus de ton poids.'}
    </p>
  )
}
