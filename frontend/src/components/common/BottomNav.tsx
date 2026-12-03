import { NavLink } from 'react-router-dom'
import { haptic } from '../../hooks/useTelegram'
import { useAuth } from '../../store/auth'
import { useT, type TKey } from '../../i18n'

const ICONS: Record<string, string> = {
  home: 'M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  missions: 'M12 2 9.5 9.5 2 12l7.5 2.5L12 22l2.5-7.5L22 12l-7.5-2.5z',
  team: 'M16 11a3 3 0 1 0-3-3 3 3 0 0 0 3 3Zm-8 0a3 3 0 1 0-3-3 3 3 0 0 0 3 3Zm0 2c-2.7 0-6 1.3-6 3.5V19h12v-2.5C14 14.3 10.7 13 8 13Zm8 0c-.4 0-.8 0-1.3.1A4.6 4.6 0 0 1 16 16.5V19h6v-2.5c0-2.2-3.3-3.5-6-3.5Z',
  profile: 'M12 12a4 4 0 1 0-4-4 4 4 0 0 0 4 4Zm0 2c-3.3 0-8 1.7-8 5v1h16v-1c0-3.3-4.7-5-8-5Z',
  admin: 'M12 2 4 5v6c0 5 3.4 9.7 8 11 4.6-1.3 8-6 8-11V5Z',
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
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-ink/95 backdrop-blur" style={{ paddingBottom: 'max(env(safe-area-inset-bottom), var(--tg-safe-area-inset-bottom, 0px))' }}>
      <div className="mx-auto flex max-w-3xl">
        {items.map(([to, icon, label]) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            onClick={() => haptic('select')}
            className={({ isActive }) =>
              `flex flex-1 flex-col items-center gap-1 py-2.5 text-[11px] font-medium transition ${isActive ? 'text-teal' : 'text-muted'}`
            }
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <path d={ICONS[icon]} />
            </svg>
            {t(label)}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}
