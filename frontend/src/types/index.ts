import type { Lang } from '../i18n'

export interface User {
  id: string
  telegram_id: number
  username: string | null
  first_name: string
  full_name: string
  photo_url: string | null
  city: string | null
  bio: string | null
  interests: string[]
  language: Lang
  age_confirmed: boolean
  onboarding_completed: boolean
  xp: number
  level: number
  level_name: string
  level_min_xp: number
  next_level_xp: number | null
}

export interface AuthPayload {
  access_token: string
  refresh_token: string
  token_type: 'bearer'
  user: User
}

export interface ApiEnvelope<T> {
  success: boolean
  data: T
  message: string
  error_code?: string
}

export interface ProfileUpdate {
  city?: string
  bio?: string
  interests?: string[]
  language?: Lang
  age_confirmed?: boolean
}
