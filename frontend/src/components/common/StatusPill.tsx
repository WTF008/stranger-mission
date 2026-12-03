import type { TeamStatus } from '../../types'
import { useT, type TKey } from '../../i18n'

const TONE: Record<string, string> = {
  LEADER_VOTING: 'text-accent',
  READY: 'text-accent',
  MISSION_ACTIVE: 'text-sage',
  SUBMITTED: 'text-sage',
  COMPLETED: 'text-accent',
  FAILED: 'text-danger',
  EXPIRED: 'text-danger',
  CANCELLED: 'text-muted',
}

/** A dot and a word — status without a badge. */
export function StatusPill({ status }: { status: TeamStatus }) {
  const t = useT()
  const tone = TONE[status] ?? 'text-muted'
  return (
    <span className={`inline-flex items-center gap-1.5 text-[13px] ${tone}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {t(`status.${status}` as TKey)}
    </span>
  )
}
