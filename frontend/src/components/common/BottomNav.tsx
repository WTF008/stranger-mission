import { NavLink } from 'react-router-dom'
import { haptic } from '../../hooks/useTelegram'
import { useAuth } from '../../store/auth'
import { useT, type TKey } from '../../i18n'

// thin line icons, drawn for this app
const ICONS: Record<string, string> = {
  home: 'M4 10.5 12 4l8 6.5V20h-5v-5.5H9V20H4z',
  missions: 'M12 3.5 14 10l6.5 2-6.5 2-2 6.5-2-6.5-6.5-2 6.5-2z',
  team: 'M8.5 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6M15.5 11a3 3 0 1 0 0-6M3 19.5c0-2.8 2.5-5 5.5-5s5.5 2.2 5.5 5M16 14.6c2.8.3 5 2.4 5 4.9',
  profile: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4.5 20c.6-3.5 3.7-6 7.5-6s6.9 2.5 7.5 6',
  admin: 'M12 3 5 6v5.5c0 4.4 3 8.2 7 9.5 4-1.3 7-5.1 7-9.5V6z',
}

export function BottomNav() {
  const t = useT()
  const isAdmin = useAuth((s) => s.user?.is_admin)
  const items: [string, string, TKey][] = [
    ['/', 'home', 'nav.home'],
    ['/missions', 'missions', 'nav.missions'],
    ['/play', 'team', 'nav.team'],
    ['/profile', 'profile', 'nav.profile'],
  ]
  if (isAdmin) items.push(['/admin', 'admin', 'nav.admin'])
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-30 border-t border-text/10 bg-ink/90 backdrop-blur-md"
      style={{ paddingBottom: 'max(env(safe-area-inset-bottom), var(--tg-safe-area-inset-bottom, 0px))' }}
    >
      <div className="mx-auto flex max-w-3xl">
        {items.map(([to, icon, label]) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            onClick={() => haptic('select')}
            className={({ isActive }) =>
              `relative flex flex-1 flex-col items-center gap-1 pb-2.5 pt-3 text-[11px] transition ${isActive ? 'text-accent' : 'text-muted hover:text-text/80'}`
            }
          >
            {({ isActive }) => (
              <>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d={ICONS[icon]} />
                </svg>
                {t(label)}
                {isActive && <span className="absolute top-0 h-px w-8 bg-accent" />}
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}
