import { VERDICTS, verdictDe } from '../lib/glossaire'

// Badge du verdict, partout où le score s'affichait (historique, tableau de bord,
// dossiers, campagne). Le score reste en base pour trier, jamais à l'écran.
const STYLE = {
  revoir: 'bg-stop-soft text-stop border-stop/30',
  corriger: 'bg-warn-soft text-warn border-warn/30',
  rien: 'bg-ok-soft text-ok border-ok/30',
}

/** `analyse` : une analyse (le verdict est déduit si absent), ou `verdict` directement. */
export default function VerdictBadge({ analyse, verdict, className = '', title }) {
  const cle = VERDICTS[verdict] ? verdict : verdictDe(analyse)
  return (
    <span title={title}
      className={`inline-flex items-center text-xs font-semibold px-2 py-0.5 rounded-md border whitespace-nowrap ${STYLE[cle]} ${className}`}>
      {VERDICTS[cle].label}
    </span>
  )
}
