/** La lanterne de cuivre qui marque aujourd'hui. */
export const Fanal = ({ className }: { className?: string | undefined }) => (
  <svg className={className} viewBox="-26 -58 52 96" aria-hidden="true">
    <circle cy="-46" r="8" fill="none" stroke="#3a2710" strokeWidth="7" />
    <circle cy="-46" r="8" fill="none" stroke="#e2b26a" strokeWidth="3.5" />
    <rect x="-17" y="-26" width="34" height="50" rx="9" fill="#fff0c4" />
    <path d="M-24-23-13-36H13L24-23Z" fill="#7a5222" />
    <path d="M-24-23-13-36H-4L-9-23Z" fill="#d3a25a" />
    <path d="M-12-23V24M12-23V24M-18 0H18" stroke="#5b3c17" strokeWidth="3" fill="none" />
    <path d="M-24 24H24L19 36H-19Z" fill="#6b471d" />
    <path d="M-24 24H-8L-6 36H-19Z" fill="#c08f49" />
  </svg>
)
