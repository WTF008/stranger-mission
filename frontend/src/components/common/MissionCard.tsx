import { Link } from 'react-router-dom'
import type { Mission } from '../../types'
import { useT, type TKey } from '../../i18n'

export const CATEGORY_EMOJI: Record<string, string> = {}

function Icon({ d }: { d: string }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  )
}
const PEOPLE = 'M16 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1M9.5 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6M21 19v-1a4 4 0 0 0-3-3.9M16 4.1a3 3 0 0 1 0 5.8'
const CLOCK = 'M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18'
const STEPS = 'M4 20v-4M10 20v-8M16 20V8M22 20V4'

export function MissionMeta({ m }: { m: Mission }) {
  const t = useT()
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] text-muted">
      <span className="inline-flex items-center gap-1.5"><Icon d={PEOPLE} />{t('mission.people', { min: m.min_team_size, max: m.max_team_size })}</span>
      <span className="inline-flex items-center gap-1.5"><Icon d={CLOCK} />{t('mission.minutes', { n: m.duration_minutes })}</span>
      <span className="inline-flex items-center gap-1.5"><Icon d={STEPS} />{t(`diff.${m.difficulty}` as TKey)}</span>
      <span className="text-accent/90">+{m.xp_reward} XP</span>
    </div>
  )
}

/** A mission as a sealed invitation: category in italic, title in the serif. */
export function MissionCard({ m }: { m: Mission }) {
  const t = useT()
  return (
    <Link
      to={`/missions/${m.id}`}
      className="group relative block overflow-hidden rounded-2xl border border-text/10 bg-surface/60 p-5 transition hover:border-accent/30 active:scale-[0.99]"
    >
      <p className="font-display text-[15px] italic text-accent/85">{t(`cat.${m.category}` as TKey)}</p>
      <h3 className="mt-1 font-display text-[28px] font-medium leading-[1.05] text-text">{m.title}</h3>
      {m.description && <p className="mt-2.5 line-clamp-2 text-[14px] leading-relaxed text-muted">{m.description}</p>}
      <div className="mt-4">
        <MissionMeta m={m} />
      </div>
    </Link>
  )
}
