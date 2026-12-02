import { Link } from 'react-router-dom'
import type { Mission } from '../../types'
import { useT, type TKey } from '../../i18n'

export const CATEGORY_EMOJI: Record<string, string> = {
  adventure: '🧭', mystery: '🕵️', creative: '🎨', social: '🤝', knowledge: '🧠', business: '💼',
}

export function MissionMeta({ m }: { m: Mission }) {
  const t = useT()
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[13px] text-muted">
      <span>👥 {t('mission.people', { min: m.min_team_size, max: m.max_team_size })}</span>
      <span>⏱ {t('mission.minutes', { n: m.duration_minutes })}</span>
      <span>📶 {t(`diff.${m.difficulty}` as TKey)}</span>
      <span className="text-gold">+{m.xp_reward} XP</span>
    </div>
  )
}

export function MissionCard({ m }: { m: Mission }) {
  const t = useT()
  return (
    <Link
      to={`/missions/${m.id}`}
      className="block rounded-3xl border border-line bg-surface p-5 transition active:scale-[0.99]"
    >
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-teal">
        <span aria-hidden>{CATEGORY_EMOJI[m.category] ?? '⭐'}</span>
        {t(`cat.${m.category}` as TKey)}
      </div>
      <h3 className="mt-2 font-display text-lg leading-snug">{m.title}</h3>
      {m.description && <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-muted">{m.description}</p>}
      <div className="mt-3">
        <MissionMeta m={m} />
      </div>
    </Link>
  )
}
