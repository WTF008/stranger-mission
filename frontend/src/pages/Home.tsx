import { Link } from 'react-router-dom'
import { Avatar } from '../components/ui/Avatar'
import { Card, SectionTitle } from '../components/ui/Card'
import { LevelBadge, LogoMark } from '../components/ui/Logo'
import { cityKey, interestEmoji, interestKey } from '../features/profile/options'
import { useAuth } from '../store/auth'
import { useT } from '../i18n'

export function Home() {
  const t = useT()
  const user = useAuth((s) => s.user)!
  const span = user.next_level_xp ? user.next_level_xp - user.level_min_xp : 1
  const progress = user.next_level_xp ? Math.min(100, ((user.xp - user.level_min_xp) / span) * 100) : 100

  return (
    <main className="min-h-dvh pb-safe">
      <div className="girih px-5 pt-6 pb-2">
        <header className="rise flex items-center gap-3">
          <Link to="/profile" aria-label={t('profile.title')}>
            <Avatar name={user.full_name || user.first_name} src={user.photo_url} size={52} />
          </Link>
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-lg leading-tight">{t('home.hello', { name: user.first_name })}</p>
            {user.city && <p className="mt-0.5 text-sm text-muted">📍 {t(cityKey(user.city))}</p>}
          </div>
          <Link
            to="/profile"
            className="flex h-11 w-11 items-center justify-center rounded-2xl border border-line bg-surface text-lg"
            aria-label={t('profile.title')}
          >
            ⚙️
          </Link>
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
                <span>
                  {user.next_level_xp ? t('home.xpToNext', { n: user.next_level_xp - user.xp }) : t('home.maxLevel')}
                </span>
              </p>
            </div>
          </div>
        </Card>
      </div>

      <div className="px-5">
        <div className="rise rise-3 mt-4 grid grid-cols-3 gap-2.5">
          {(
            [
              ['home.stats.missions', 0],
              ['home.stats.teams', 0],
              ['home.stats.badges', 0],
            ] as const
          ).map(([k, v]) => (
            <div key={k} className="rounded-2xl border border-line bg-surface px-3 py-3.5 text-center">
              <p className="font-display text-xl">{v}</p>
              <p className="mt-0.5 text-xs text-muted">{t(k)}</p>
            </div>
          ))}
        </div>

        <SectionTitle>{t('home.missions')}</SectionTitle>
        <div className="rise rise-4 relative overflow-hidden rounded-3xl border border-gold/25 bg-gradient-to-br from-surface-2 via-surface to-ink p-5">
          <div className="pointer-events-none absolute -right-10 -top-10 opacity-15">
            <LogoMark size={150} missing={false} />
          </div>
          <span className="inline-flex rounded-full bg-gold/15 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-gold">
            {t('common.soon')}
          </span>
          <h3 className="mt-3 font-display text-xl">Hidden Bukhara</h3>
          <p className="mt-1 text-sm text-teal">{t('home.featured.meta')}</p>
          <p className="mt-3 max-w-[90%] text-sm leading-relaxed text-muted">{t('home.featured.text')}</p>
        </div>

        <SectionTitle>{t('home.howItWorks')}</SectionTitle>
        <ol className="space-y-2.5">
          {(['home.how1', 'home.how2', 'home.how3'] as const).map((k, i) => (
            <li key={k} className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3.5 text-[14px]">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-teal/10 font-display text-xs text-teal">
                {i + 1}
              </span>
              {t(k)}
            </li>
          ))}
        </ol>

        {user.interests.length > 0 && (
          <>
            <SectionTitle>{t('home.interests')}</SectionTitle>
            <div className="flex flex-wrap gap-2">
              {user.interests.map((i) => (
                <span key={i} className="rounded-full border border-line bg-surface px-3 py-1.5 text-sm">
                  {interestEmoji(i)} {t(interestKey(i))}
                </span>
              ))}
            </div>
          </>
        )}

        <p className="mt-10 text-center text-[11px] text-muted/50">STRANGER MISSION · Sprint 1</p>
      </div>
    </main>
  )
}
