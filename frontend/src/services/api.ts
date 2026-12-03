import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios'
import { useAuth } from '../store/auth'
import type {
  AdminMission, AdminQueueAll, AdminQueueEntry, AdminSubmission, AdminTeam, AdminTeamView, AdminUser, AdminUserDetail, ApiEnvelope, AuthPayload, ChatMessage, Mission,
  MissionInput, PlayState, ProfileUpdate, Stats, TeamDetail, User,
} from '../types'
import { getInitData } from '../hooks/useTelegram'

export type AdminUserFilter = 'all' | 'active' | 'blocked' | 'blacklisted' | 'penalized'

export const BASE = (import.meta.env.VITE_API_URL ?? 'http://localhost:8000').replace(/\/$/, '')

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
  } catch (e) {
    const code = errorCode(e)
    if (code === 'USER_BLOCKED' || code === 'USER_AUTO_BLOCKED') useAuth.getState().setSessionError(code)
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
  async loginDev(n = 1) {
    const r = await http.post<ApiEnvelope<AuthPayload>>('/auth/dev', {
      telegram_id: 100000000 + n, first_name: `Dev${n}`, username: `dev${n}`,
    })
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
  async stats() {
    return (await http.get<ApiEnvelope<Stats>>('/users/me/stats')).data.data
  },
  async missions(category?: string) {
    return (await http.get<ApiEnvelope<Mission[]>>('/missions', { params: category ? { category } : {} })).data.data
  },
  async mission(id: string) {
    return (await http.get<ApiEnvelope<Mission>>(`/missions/${id}`)).data.data
  },
  async playState() {
    return (await http.get<ApiEnvelope<PlayState>>('/missions/me/state')).data.data
  },
  async join(id: string, preferred_team_size?: number) {
    return (await http.post<ApiEnvelope<PlayState>>(`/missions/${id}/join`, { preferred_team_size })).data.data
  },
  async leaveQueue() {
    await http.delete('/missions/queue')
  },
  async team(id: string) {
    return (await http.get<ApiEnvelope<TeamDetail>>(`/teams/${id}`)).data.data
  },
  async vote(id: string, candidate_user_id: string) {
    return (await http.post<ApiEnvelope<TeamDetail>>(`/teams/${id}/vote`, { candidate_user_id })).data.data
  },
  async ready(id: string) {
    return (await http.post<ApiEnvelope<TeamDetail>>(`/teams/${id}/ready`)).data.data
  },
  async start(id: string) {
    return (await http.post<ApiEnvelope<TeamDetail>>(`/teams/${id}/start`)).data.data
  },
  async leaveTeam(id: string) {
    await http.post(`/teams/${id}/leave`)
  },
  async messages(id: string) {
    return (await http.get<ApiEnvelope<ChatMessage[]>>(`/teams/${id}/messages`)).data.data
  },
  async sendMessage(id: string, content: string) {
    return (await http.post<ApiEnvelope<ChatMessage>>(`/teams/${id}/messages`, { content })).data.data
  },
  async reveal(id: string, clueId: string) {
    return (await http.post<ApiEnvelope<TeamDetail>>(`/teams/${id}/clues/${clueId}/reveal`)).data.data
  },
  async submit(id: string, answer: string) {
    return (await http.post<ApiEnvelope<{ result: { status: string; attempts_left?: number }; team: TeamDetail }>>(
      `/teams/${id}/submissions`, { answer },
    )).data.data
  },
  admin: {
    async missions() {
      return (await http.get<ApiEnvelope<AdminMission[]>>('/admin/missions')).data.data
    },
    async mission(id: string) {
      return (await http.get<ApiEnvelope<AdminMission>>(`/admin/missions/${id}`)).data.data
    },
    async create(body: MissionInput) {
      return (await http.post<ApiEnvelope<AdminMission>>('/admin/missions', body)).data.data
    },
    async update(id: string, body: MissionInput) {
      return (await http.patch<ApiEnvelope<AdminMission>>(`/admin/missions/${id}`, body)).data.data
    },
    async publish(id: string) {
      return (await http.post<ApiEnvelope<AdminMission>>(`/admin/missions/${id}/publish`)).data.data
    },
    async close(id: string) {
      return (await http.post<ApiEnvelope<AdminMission>>(`/admin/missions/${id}/close`)).data.data
    },
    async queue(id: string) {
      return (await http.get<ApiEnvelope<AdminQueueEntry[]>>(`/admin/missions/${id}/queue`)).data.data
    },
    async matchNow(id: string) {
      return (await http.post<ApiEnvelope<{ teams_formed: number }>>(`/admin/missions/${id}/match-now`)).data.data
    },
    async teams(missionId?: string, status: 'all' | 'open' | 'finished' = 'all') {
      return (await http.get<ApiEnvelope<AdminTeam[]>>('/admin/teams', {
        params: { status, ...(missionId ? { mission_id: missionId } : {}) },
      })).data.data
    },
    async team(id: string) {
      return (await http.get<ApiEnvelope<AdminTeamView>>(`/admin/teams/${id}`)).data.data
    },
    async cancelTeam(id: string) {
      await http.post(`/admin/teams/${id}/cancel`)
    },
    async users(q: string, status: AdminUserFilter, offset = 0) {
      return (await http.get<ApiEnvelope<{ total: number; items: AdminUser[] }>>('/admin/users', {
        params: { q, status, offset, limit: 50 },
      })).data.data
    },
    async user(id: string) {
      return (await http.get<ApiEnvelope<AdminUserDetail>>(`/admin/users/${id}`)).data.data
    },
    async block(id: string) {
      return (await http.post<ApiEnvelope<AdminUser>>(`/admin/users/${id}/block`)).data.data
    },
    async unblock(id: string) {
      return (await http.post<ApiEnvelope<AdminUser>>(`/admin/users/${id}/unblock`)).data.data
    },
    async unblacklist(id: string) {
      return (await http.post<ApiEnvelope<AdminUser>>(`/admin/users/${id}/unblacklist`)).data.data
    },
    async resetPenalties(id: string) {
      return (await http.post<ApiEnvelope<AdminUser>>(`/admin/users/${id}/reset-penalties`)).data.data
    },
    async queueAll() {
      return (await http.get<ApiEnvelope<AdminQueueAll[]>>('/admin/queue')).data.data
    },
    async submissions() {
      return (await http.get<ApiEnvelope<AdminSubmission[]>>('/admin/submissions')).data.data
    },
    async approve(id: string, comment?: string) {
      await http.post(`/admin/submissions/${id}/approve`, { comment })
    },
    async reject(id: string, comment?: string) {
      await http.post(`/admin/submissions/${id}/reject`, { comment })
    },
    async analytics() {
      return (await http.get<ApiEnvelope<Record<string, number>>>('/admin/analytics')).data.data
    },
  },
  async meta() {
    const r = await http.get<ApiEnvelope<{ bot_username: string | null }>>('/meta')
    return r.data.data
  },
}
