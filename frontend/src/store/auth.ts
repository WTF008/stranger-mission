import { create } from 'zustand'
import type { Lang } from '../i18n'
import type { User } from '../types'

interface AuthState {
  accessToken: string | null
  refreshToken: string | null
  user: User | null
  lang: Lang
  /** Set when a silent re-login is refused (blocked account); AuthGate shows the error screen. */
  sessionError: string | null
  setSessionError: (code: string | null) => void
  setAuth: (access: string, refresh: string, user: User) => void
  setTokens: (access: string, refresh: string) => void
  setUser: (user: User) => void
  setLang: (lang: Lang) => void
  clear: () => void
}

// Tokens live in memory only: every Mini App launch re-authenticates with fresh initData.
export const useAuth = create<AuthState>((set) => ({
  accessToken: null,
  refreshToken: null,
  user: null,
  lang: 'uz',
  sessionError: null,
  setSessionError: (sessionError) => set({ sessionError }),
  setAuth: (accessToken, refreshToken, user) => set({ accessToken, refreshToken, user, lang: user.language }),
  setTokens: (accessToken, refreshToken) => set({ accessToken, refreshToken }),
  setUser: (user) => set({ user, lang: user.language }),
  setLang: (lang) => set({ lang }),
  clear: () => set({ accessToken: null, refreshToken: null, user: null }),
}))
