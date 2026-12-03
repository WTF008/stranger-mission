import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { AuthGate } from '../features/auth/AuthGate'
import { useTelegramSetup } from '../hooks/useTelegram'
import { PresenceSocket } from '../hooks/usePresence'
import { useAuth } from '../store/auth'
import { Providers } from './providers'
import { AppRoutes } from './router'

function HtmlLang() {
  const lang = useAuth((s) => s.lang)
  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])
  return null
}

function Column({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation()
  const wide = pathname.startsWith('/team/')
  return <div className={`mx-auto w-full ${wide ? 'max-w-6xl' : 'max-w-3xl'}`}>{children}</div>
}

export default function App() {
  useTelegramSetup()
  return (
    <Providers>
      <HtmlLang />
      <AuthGate>
        <PresenceSocket />
        <Column>
          <AppRoutes />
        </Column>
      </AuthGate>
    </Providers>
  )
}
