import type { TeamStatus } from '../../types'
import { useT, type TKey } from '../../i18n'

const TONE: Record<string, string> = {
  LEADER_VOTING: 'bg-gold/15 text-gold',
  READY: 'bg-gold/15 text-gold',
  MISSION_ACTIVE: 'bg-teal/15 text-teal',
  SUBMITTED: 'bg-sky-400/15 text-sky-300',
  COMPLETED: 'bg-teal/20 text-teal',
  FAILED: 'bg-danger/15 text-danger',
  EXPIRED: 'bg-danger/15 text-danger',
  CANCELLED: 'bg-line text-muted',
}

export function StatusPill({ status }: { status: TeamStatus }) {
  const t = useT()
  return (
    <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide ${TONE[status] ?? 'bg-line text-muted'}`}>
      {t(`status.${status}` as TKey)}
    </span>
  )
}
