import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Avatar } from '../components/ui/Avatar'
import { Button } from '../components/ui/Button'
import { SectionTitle } from '../components/ui/Card'
import { LevelBadge, LogoMark } from '../components/ui/Logo'
import { MissionCard, MissionMeta } from '../components/common/MissionCard'
import { cityKey } from '../features/profile/options'
import { api } from '../services/api'
import { useAuth } from '../store/auth'
import { BlacklistNotice, useBlacklistLeft } from '../features/discipline/Discipline'
import { useT, type TKey } from '../i18n'

export function Home() {
  const t = useT()
  const user = useAuth((s) => s.user)!
  const blacklisted = useBlacklistLeft() > 0
  const play = useQuery({ queryKey: ['playState'], queryFn: api.playState, refetchInterval: 20_000 })
  const stats = useQuery({ queryKey: ['stats'], queryFn: api.stats })
  const missions = useQuery({ queryKey: ['missions', 'all'], queryFn: () => api.missions() })
  const span = user.next_level_xp ? user.next_level_xp - user.level_min_xp : 1
  const progress = user.next_level_xp ? Math.min(100, ((user.xp - user.level_min_xp) / span) * 100) : 100
  const ps = play.data
  const [featured, ...rest] = missions.data ?? []

  return (
    <main className="min-h-dvh px-6 pt-6 pb-28">
      <header className="flex items-center gap-3">
        <Link to="/profile" aria-label={t('profile.title')}>
          <Avatar name={user.full_name || user.first_name} src={user.photo_url} size={44} />
        </Link>
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-[22px] font-medium leading-tight">{t('home.hello', { name: user.first_name })}</p>
          {user.city && <p className="text-[13px] text-muted">{t(cityKey(user.city))}</p>}
        </div>
        <Link to="/profile" aria-label={t('home.level', { n: user.level })}>
          <LevelBadge level={user.level} size={48} />
        </Link>
      </header>

      {/* Hero: the player's live state, or the next mission as an invitation */}
      <section className="mt-10">
        {blacklisted && (!ps || ps.state === 'idle') ? (
          <BlacklistNotice />
        ) : ps && ps.state !== 'idle' ? (
          <div className="relative overflow-hidden rounded-2xl border border-accent/25 bg-accent/[0.04] p-6">
            <div className="absolute -right-6 -top-6 opacity-40"><LogoMark size={130} motion="loop" missing={false} /></div>
            <p className="font-display text-[15px] italic text-accent">{ps.state === 'in_team' ? t('state.inTeam') : t('state.waiting')}</p>
            <h1 className="mt-1 max-w-[14ch] font-display text-[38px] font-medium leading-[1.02]">
              {ps.state === 'in_team' ? t('home.heroTeam') : t('home.heroQueue')}
            </h1>
            <div className="mt-6">
              <Link to={ps.state === 'in_team' ? `/team/${ps.team_id}` : '/queue'} className="block">
                <Button>{ps.state === 'in_team' ? t('home.backToTeam') : t('home.backToQueue')}</Button>
              </Link>
            </div>
          </div>
        ) : featured ? (
          <div>
            <p className="font-display text-[16px] italic text-accent">{t('home.next')}</p>
            <h1 className="mt-1 font-display text-[50px] font-medium leading-[0.98]">{featured.title}</h1>
            {featured.description && <p className="mt-4 line-clamp-3 max-w-[38ch] text-[15px] leading-relaxed text-muted">{featured.description}</p>}
            <div className="mt-4"><MissionMeta m={featured} /></div>
            <div className="mt-6">
              <Link to={`/missions/${featured.id}`} className="block"><Button>{t('home.open')}</Button></Link>
            </div>
          </div>
        ) : (
          <div>
            <h1 className="max-w-[16ch] font-display text-[40px] font-medium leading-[1.02]">{t('home.sealed')}</h1>
            <p className="mt-4 text-[15px] text-muted">{t('mission.empty')}</p>
          </div>
        )}
      </section>

      {/* Progress, quietly */}
      <section className="mt-12 border-t border-text/10 pt-6">
        <div className="flex items-baseline justify-between">
          <p className="font-display text-[22px] font-medium">{user.level_name}</p>
          <p className="text-[13px] text-muted">{user.xp} XP</p>
        </div>
        <div className="mt-3 h-px w-full bg-text/10">
          <div className="h-px bg-accent transition-all" style={{ width: `${Math.max(progress, 2)}%` }} />
        </div>
        <p className="mt-2 text-[12px] text-muted">
          {user.next_level_xp ? t('home.xpToNext', { n: user.next_level_xp - user.xp }) : t('home.maxLevel')}
        </p>
        <dl className="mt-7 grid grid-cols-3">
          {(
            [
              ['home.stats.missions', stats.data?.missions_completed ?? 0],
              ['home.stats.teams', stats.data?.teams ?? 0],
              ['home.stats.badges', stats.data?.badges.length ?? 0],
            ] as const
          ).map(([k, v]) => (
            <div key={k}>
              <dd className="font-display text-[34px] font-medium leading-none">{v}</dd>
              <dt className="mt-1 text-[12px] text-muted">{t(k)}</dt>
            </div>
          ))}
        </dl>
        {stats.data && stats.data.badges.length > 0 && (
          <div className="mt-6 flex flex-wrap gap-2">
            {stats.data.badges.map((b) => (
              <span key={b} className="rounded-full border border-accent/30 px-3 py-1 font-display text-[15px] italic text-accent">
                {t(`badge.${b}` as TKey)}
              </span>
            ))}
          </div>
        )}
      </section>

      {rest.length > 0 && (
        <>
          <div className="flex items-baseline justify-between">
            <SectionTitle>{t('home.more')}</SectionTitle>
            <Link to="/missions" className="text-[13px] text-accent">{t('home.seeAll')}</Link>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {rest.slice(0, 4).map((m) => <MissionCard key={m.id} m={m} />)}
          </div>
        </>
      )}

      <SectionTitle>{t('home.howItWorks')}</SectionTitle>
      <ol className="divide-y divide-text/10 border-y border-text/10">
        {(['home.how1', 'home.how2', 'home.how3'] as const).map((k, i) => (
          <li key={k} className="flex items-baseline gap-4 py-3.5 text-[15px] text-text/90">
            <span className="w-4 shrink-0 font-display text-[20px] text-accent">{i + 1}</span>
            {t(k)}
          </li>
        ))}
      </ol>
    </main>
  )
}
