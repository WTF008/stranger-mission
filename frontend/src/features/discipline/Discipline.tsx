import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { useCountdown, fmtDuration } from '../../hooks/useCountdown'
import { api } from '../../services/api'
import { useAuth } from '../../store/auth'
import { useT } from '../../i18n'
import type { Discipline, TeamDetail } from '../../types'

const graceMin = (d: Discipline) => Math.max(1, Math.round(d.exit_grace_seconds / 60))

/** Seconds of blacklist left for the signed-in player (0 when free). Refreshes the profile when it ends. */
export function useBlacklistLeft(): number {
  const until = useAuth((s) => s.user?.discipline?.blacklisted_until ?? null)
  const setUser = useAuth((s) => s.setUser)
  const left = useCountdown(until)
  useEffect(() => {
    if (until && left === 0) api.me().then(setUser).catch(() => undefined)
  }, [until, left, setUser])
  return left ?? 0
}

export function BlacklistNotice({ compact = false }: { compact?: boolean }) {
  const t = useT()
  const left = useBlacklistLeft()
  if (!left) return null
  if (compact) {
    return (
      <div className="rounded-2xl border border-danger/30 bg-danger/[0.05] p-5" role="status">
        <div className="flex items-end justify-between gap-4">
          <h2 className="font-display text-[24px] font-medium leading-tight">{t('discipline.blacklistTitle')}</h2>
          <div className="shrink-0 text-right">
            <p className="text-[11px] text-muted">{t('discipline.timeLeft')}</p>
            <p className="font-display text-[30px] font-medium leading-none tabular-nums text-danger">{fmtDuration(left)}</p>
          </div>
        </div>
        <p className="mt-3 text-[14px] leading-relaxed text-muted">{t('discipline.blacklistText')}</p>
      </div>
    )
  }
  return (
    <div className="rounded-2xl border border-danger/30 bg-danger/[0.05] p-6" role="status">
      <h2 className="font-display text-[36px] font-medium leading-[1.02]">{t('discipline.blacklistTitle')}</h2>
      <p className="mt-3 max-w-[34ch] text-[14px] leading-relaxed text-muted">{t('discipline.blacklistText')}</p>
      <div className="mt-6 border-t border-danger/20 pt-4">
        <p className="text-[12px] text-muted">{t('discipline.timeLeft')}</p>
        <p className="mt-1 font-display text-[56px] font-medium leading-none tabular-nums text-danger">{fmtDuration(left)}</p>
      </div>
    </div>
  )
}

/** Shown in the Team Room during leader vote and ready: the one rule that costs XP. */
export function ExitWarning() {
  const t = useT()
  const d = useAuth((s) => s.user?.discipline)
  if (!d) return null
  return (
    <div className="mb-6 border-l-2 border-accent/60 pl-4">
      <p className="font-display text-[19px] font-medium leading-snug">{t('discipline.warnTitle')}</p>
      <p className="mt-1 text-[13px] leading-relaxed text-muted">{t('discipline.warnText', { min: graceMin(d), xp: d.exit_penalty_xp })}</p>
      {d.exit_strikes > 0 && (
        <p className="mt-1.5 text-[13px] text-danger">{t('discipline.strikes', { n: d.exit_strikes, limit: d.exits_per_blacklist })}</p>
      )}
    </div>
  )
}

export function KickedNotice({ penalty }: { penalty: NonNullable<TeamDetail['my_penalty']> }) {
  const t = useT()
  const navigate = useNavigate()
  const d = useAuth((s) => s.user?.discipline)
  return (
    <div className="mb-6 rounded-2xl border border-danger/30 bg-danger/[0.05] p-5">
      <h2 className="font-display text-[26px] font-medium leading-tight">{t('discipline.kickedTitle')}</h2>
      <p className="mt-2 text-[14px] leading-relaxed text-muted">
        {t('discipline.kickedText')}{penalty.xp_delta !== 0 && <> {t('discipline.kickedXp', { xp: Math.abs(penalty.xp_delta) })}</>}
      </p>
      {d && penalty.action === 'warning' && d.exit_strikes > 0 && (
        <p className="mt-2 text-[13px] text-danger">{t('discipline.strikes', { n: d.exit_strikes, limit: d.exits_per_blacklist })}</p>
      )}
      {d && penalty.action === 'blacklist' && (
        <p className="mt-2 text-[13px] text-danger">{t('discipline.kickedBlacklist', { limit: d.exits_per_blacklist, minutes: d.blacklist_minutes })}</p>
      )}
      <div className="mt-5">
        <Button variant="secondary" onClick={() => navigate('/missions', { replace: true })}>{t('team.back')}</Button>
      </div>
    </div>
  )
}

/** Profile: the rules in one paragraph, and the player's record once there is one. */
export function DisciplineSection() {
  const t = useT()
  const d = useAuth((s) => s.user?.discipline)
  if (!d) return null
  const stats: [string, string][] = [
    [t('discipline.penalties'), String(d.penalty_count)],
    [t('discipline.warnings'), `${d.exit_strikes} / ${d.exits_per_blacklist}`],
    [t('discipline.blacklists'), `${d.blacklist_count} / ${d.blacklists_before_block}`],
  ]
  return (
    <section className="mt-10">
      <h2 className="font-display text-[22px] font-medium">{t('discipline.title')}</h2>
      <p className="mt-2 text-[13px] leading-relaxed text-muted">
        {t('discipline.rules', { min: graceMin(d), xp: d.exit_penalty_xp, exits: d.exits_per_blacklist, minutes: d.blacklist_minutes, lists: d.blacklists_before_block })}
      </p>
      {d.penalty_count > 0 && (
        <dl className="mt-4 grid grid-cols-3 border-y border-text/10 py-4">
          {stats.map(([k, v]) => (
            <div key={k}>
              <dd className="font-display text-[26px] font-medium leading-none text-danger">{v}</dd>
              <dt className="mt-1.5 text-[12px] text-muted">{k}</dt>
            </div>
          ))}
        </dl>
      )}
      <div className="mt-4"><BlacklistNotice compact /></div>
    </section>
  )
}
