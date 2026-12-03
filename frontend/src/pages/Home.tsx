import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Avatar } from '../components/ui/Avatar'
import { Card, SectionTitle } from '../components/ui/Card'
import { LevelBadge } from '../components/ui/Logo'
import { MissionCard } from '../components/common/MissionCard'
import { cityKey } from '../features/profile/options'
import { api } from '../services/api'
import { useAuth } from '../store/auth'
import { useT, type TKey } from '../i18n'

const BADGE_EMOJI: Record<string, string> = { FIRST_MISSION: '🎯', STRANGER_FRIEND: '🤝', PERFECT_TEAM: '💎', TEAM_LEADER: '👑' }

export function Home() {
  const t = useT()
  const user = useAuth((s) => s.user)!
  const play = useQuery({ queryKey: ['playState'], queryFn: api.playState, refetchInterval: 20_000 })
  const stats = useQuery({ queryKey: ['stats'], queryFn: api.stats })
  const missions = useQuery({ queryKey: ['missions', 'all'], queryFn: () => api.missions() })
  const span = user.next_level_xp ? user.next_level_xp - user.level_min_xp : 1
  const progress = user.next_level_xp ? Math.min(100, ((user.xp - user.level_min_xp) / span) * 100) : 100
  const ps = play.data

  return (
    <main className="min-h-dvh pb-28">
      <div className="girih px-5 pt-6 pb-2">
        <header className="rise flex items-center gap-3">
          <Link to="/profile" aria-label={t('profile.title')}>
            <Avatar name={user.full_name || user.first_name} src={user.photo_url} size={52} />
          </Link>
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-lg leading-tight">{t('home.hello', { name: user.first_name })}</p>
            {user.city && <p className="mt-0.5 text-sm text-muted">📍 {t(cityKey(user.city))}</p>}
          </div>
        </header>

        <Card className="rise rise-2 mt-6 overflow-hidden">
          <div className="flex items-center gap-4">
            <LevelBadge level={user.level} />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-teal">{t('home.level', { n: user.level })}</p>
              <p className="truncate font-display text-[17px]">{user.level_name}</p>
              <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-line">
                <div className="h-full rounded-full bg-gradient-to-r from-teal to-gold transition-all" style={{ width: `${progress}%` }} />
              </div>
              <p className="mt-1.5 flex justify-between text-xs text-muted">
                <span>{user.xp} XP</span>
                <span>{user.next_level_xp ? t('home.xpToNext', { n: user.next_level_xp - user.xp }) : t('home.maxLevel')}</span>
              </p>
            </div>
          </div>
        </Card>
      </div>

      <div className="px-5">
        {ps && ps.state !== 'idle' && (
          <Link
            to={ps.state === 'in_team' ? `/team/${ps.team_id}` : '/queue'}
            className="rise mt-4 flex items-center gap-3 rounded-3xl border border-teal/40 bg-teal/10 p-4"
          >
            <span className="relative flex h-3 w-3">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-teal opacity-60" />
              <span className="relative inline-flex h-3 w-3 rounded-full bg-teal" />
            </span>
            <span className="flex-1 text-[15px] font-medium">{ps.state === 'in_team' ? t('state.inTeam') : t('state.waiting')}</span>
            <span className="text-sm font-semibold text-teal">{t('state.open')} →</span>
          </Link>
        )}

        <div className="rise rise-3 mt-4 grid grid-cols-3 gap-2.5">
          {(
            [
              ['home.stats.missions', stats.data?.missions_completed ?? 0],
              ['home.stats.teams', stats.data?.teams ?? 0],
              ['home.stats.badges', stats.data?.badges.length ?? 0],
            ] as const
          ).map(([k, v]) => (
            <div key={k} className="rounded-2xl border border-line bg-surface px-3 py-3.5 text-center">
              <p className="font-display text-xl">{v}</p>
              <p className="mt-0.5 text-xs text-muted">{t(k)}</p>
            </div>
          ))}
        </div>

        {stats.data && stats.data.badges.length > 0 && (
          <>
            <SectionTitle>{t('home.badges')}</SectionTitle>
            <div className="flex flex-wrap gap-2">
              {stats.data.badges.map((b) => (
                <span key={b} className="rounded-full border border-gold/30 bg-gold/10 px-3 py-1.5 text-sm text-gold">
                  {BADGE_EMOJI[b] ?? '🏅'} {t(`badge.${b}` as TKey)}
                </span>
              ))}
            </div>
          </>
        )}

        <div className="flex items-baseline justify-between">
          <SectionTitle>{t('home.missions')}</SectionTitle>
          <Link to="/missions" className="text-sm text-teal">{t('home.seeAll')} →</Link>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          {missions.data?.slice(0, 4).map((m) => <MissionCard key={m.id} m={m} />)}
          {missions.data && missions.data.length === 0 && <p className="text-sm text-muted">{t('mission.empty')}</p>}
        </div>

        <SectionTitle>{t('home.howItWorks')}</SectionTitle>
        <ol className="space-y-2.5">
          {(['home.how1', 'home.how2', 'home.how3'] as const).map((k, i) => (
            <li key={k} className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3.5 text-[14px]">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-teal/10 font-display text-xs text-teal">{i + 1}</span>
              {t(k)}
            </li>
          ))}
        </ol>
      </div>
    </main>
  )
}
