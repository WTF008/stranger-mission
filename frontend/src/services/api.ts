import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios'
import { useAuth } from '../store/auth'
import type { ApiEnvelope, AuthPayload, ProfileUpdate, User } from '../types'
import { getInitData } from '../hooks/useTelegram'

const BASE = (import.meta.env.VITE_API_URL ?? 'http://localhost:8000').replace(/\/$/, '')

export const http = axios.create({ baseURL: `${BASE}/api/v1`, timeout: 75_000 })

http.interceptors.request.use((cfg) => {
  const token = useAuth.getState().accessToken
  if (token) cfg.headers.Authorization = `Bearer ${token}`
  return cfg
})

let refreshing: Promise<boolean> | null = null

async function renewSession(): Promise<boolean> {
  const { refreshToken, setTokens, setAuth } = useAuth.getState()
  try {
    if (refreshToken) {
      const r = await axios.post<ApiEnvelope<{ access_token: string; refresh_token: string }>>(
        `${BASE}/api/v1/auth/refresh`,
        { refresh_token: refreshToken },
      )
      setTokens(r.data.data.access_token, r.data.data.refresh_token)
      return true
    }
  } catch {
    /* fall through to initData login */
  }
  const initData = getInitData()
  if (!initData) return false
  try {
    const r = await axios.post<ApiEnvelope<AuthPayload>>(`${BASE}/api/v1/auth/telegram`, { init_data: initData })
    const d = r.data.data
    setAuth(d.access_token, d.refresh_token, d.user)
    return true
  } catch {
    return false
  }
}

http.interceptors.response.use(undefined, async (error: AxiosError<ApiEnvelope<null>>) => {
  const cfg = error.config as (InternalAxiosRequestConfig & { _retried?: boolean }) | undefined
  if (error.response?.status === 401 && cfg && !cfg._retried && !cfg.url?.startsWith('/auth/')) {
    cfg._retried = true
    refreshing ??= renewSession().finally(() => (refreshing = null))
    if (await refreshing) return http(cfg)
  }
  return Promise.reject(error)
})

export function errorCode(e: unknown): string {
  const ax = e as AxiosError<ApiEnvelope<null>>
  if (ax?.response?.data?.error_code) return ax.response.data.error_code
  if (ax?.code === 'ERR_NETWORK' || ax?.code === 'ECONNABORTED') return 'NETWORK'
  return 'UNKNOWN'
}

export const api = {
  async loginTelegram(initData: string) {
    const r = await http.post<ApiEnvelope<AuthPayload>>('/auth/telegram', { init_data: initData })
    return r.data.data
  },
  async loginDev() {
    const r = await http.post<ApiEnvelope<AuthPayload>>('/auth/dev', {})
    return r.data.data
  },
  async me() {
    const r = await http.get<ApiEnvelope<User>>('/users/me')
    return r.data.data
  },
  async updateMe(body: ProfileUpdate) {
    const r = await http.patch<ApiEnvelope<User>>('/users/me', body)
    return r.data.data
  },
  async meta() {
    const r = await http.get<ApiEnvelope<{ bot_username: string | null }>>('/meta')
    return r.data.data
  },
}
