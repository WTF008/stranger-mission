import { useEffect } from 'react'
import { AuthGate } from '../features/auth/AuthGate'
import { useTelegramSetup } from '../hooks/useTelegram'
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

export default function App() {
  useTelegramSetup()
  return (
    <Providers>
      <HtmlLang />
      <AuthGate>
        <AppRoutes />
      </AuthGate>
    </Providers>
  )
}
