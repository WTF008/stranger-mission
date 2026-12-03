import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { api, errorCode } from '../../services/api'
import { getInitData, getTelegram } from '../../hooks/useTelegram'
import { useAuth } from '../../store/auth'
import { detectLang } from '../../i18n'
import { Splash } from '../../pages/Splash'
import { OpenInTelegram } from '../../pages/OpenInTelegram'
import { ErrorScreen } from '../../pages/ErrorScreen'

const DEV_AUTH = import.meta.env.VITE_DEV_AUTH === 'true'

type State = { kind: 'loading' } | { kind: 'ready' } | { kind: 'outside' } | { kind: 'error'; code: string }

export function AuthGate({ children }: { children: ReactNode }) {
  const setAuth = useAuth((s) => s.setAuth)
  const setLang = useAuth((s) => s.setLang)
  const sessionError = useAuth((s) => s.sessionError)
  const [state, setState] = useState<State>({ kind: 'loading' })

  const login = useCallback(async () => {
    setState({ kind: 'loading' })
    const initData = getInitData()
    // Show the splash in the user's Telegram language until the profile arrives.
    setLang(detectLang(getTelegram()?.initDataUnsafe?.user?.language_code))
    if (!initData && !DEV_AUTH) {
      setState({ kind: 'outside' })
      return
    }
    try {
      // dev only: ?dev=N picks a test user and survives reloads within the tab
      const param = new URLSearchParams(window.location.search).get('dev')
      if (param) sessionStorage.setItem('devN', param)
      const devN = Number(param ?? sessionStorage.getItem('devN') ?? '1') || 1
      const d = initData ? await api.loginTelegram(initData) : await api.loginDev(devN)
      setAuth(d.access_token, d.refresh_token, d.user)
      setState({ kind: 'ready' })
    } catch (e) {
      setState({ kind: 'error', code: errorCode(e) })
    }
  }, [setAuth, setLang])

  useEffect(() => {
    void login()
  }, [login])

  if (sessionError) return <ErrorScreen code={sessionError} onRetry={() => { useAuth.getState().setSessionError(null); void login() }} />
  if (state.kind === 'loading') return <Splash />
  if (state.kind === 'outside') return <OpenInTelegram />
  if (state.kind === 'error') return <ErrorScreen code={state.code} onRetry={login} />
  return <>{children}</>
}
