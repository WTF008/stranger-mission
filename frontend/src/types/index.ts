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
  is_admin: boolean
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

export interface Mission {
  id: string
  title: string
  description: string
  category: string
  difficulty: string
  city: string
  location_name: string
  latitude: number | null
  longitude: number | null
  min_team_size: number
  optimal_team_size: number
  max_team_size: number
  duration_minutes: number
  xp_reward: number
  verification_type: 'code' | 'manual'
  max_attempts: number
  safety_rules: string
  status: string
  roles: string[]
}

export interface QueueInfo {
  mission_id: string
  mission_title: string
  current_participants: number
  required_minimum: number
  optimal: number
  maximum: number
  preferred_team_size: number | null
  waited_seconds: number
  fallback_after_seconds: number
}

export type PlayState =
  | { state: 'idle' }
  | { state: 'waiting'; queue: QueueInfo }
  | { state: 'in_team'; team_id: string }

export type TeamStatus =
  | 'LEADER_VOTING' | 'READY' | 'MISSION_ACTIVE' | 'SUBMITTED' | 'COMPLETED' | 'FAILED' | 'EXPIRED' | 'CANCELLED'

export interface TeamMemberView {
  user_id: string
  first_name: string
  full_name: string
  photo_url: string | null
  role: string
  is_ready: boolean
  status: 'active' | 'left' | 'done'
  is_leader: boolean
  is_me: boolean
}

export interface TeamDetail {
  id: string
  status: TeamStatus
  mission: Mission
  leader_id: string | null
  vote: { open: boolean; deadline: string | null; round: number; my_vote: string | null; counts: Record<string, number>; voters: number }
  members: TeamMemberView[]
  my_role: string | null
  is_member: boolean
  started_at: string | null
  deadline_at: string | null
  completed_at: string | null
  server_time: string
  my_clues: { id: string; role: string; clue_type: string; content: string | null; is_revealed: boolean }[]
  revealed_clues: { id: string; role: string; content: string; owner_name: string }[]
  submissions: { id: string; answer: string; status: 'pending' | 'approved' | 'rejected'; review_comment: string | null; created_at: string }[]
  attempts_left: number | null
  can_submit: boolean
}

export interface ChatMessage {
  id: string
  kind: 'text' | 'system'
  content: string | { key: string; params: Record<string, string | number> }
  user_id: string | null
  author_name: string | null
  author_photo: string | null
  created_at: string
}

export interface Stats {
  missions_completed: number
  teams: number
  badges: string[]
}

export interface ClueInput {
  id?: string
  role: string
  content: string
  clue_type?: string
}

export interface MissionInput {
  title: string
  description: string
  category: string
  difficulty: string
  city: string
  location_name: string
  latitude: number | null
  longitude: number | null
  min_team_size: number
  optimal_team_size: number
  max_team_size: number
  duration_minutes: number
  xp_reward: number
  verification_type: 'code' | 'manual'
  answer_code: string | null
  max_attempts: number
  safety_rules: string
  clues: ClueInput[]
}

export interface AdminMission extends Mission {
  answer_code: string | null
  published_at: string | null
  clues: (ClueInput & { id: string })[]
  queue_count: number
  open_teams: number
}

export interface AdminTeam {
  id: string
  status: TeamStatus
  mission_title: string
  created_at: string
  leader_id: string | null
  members: { user_id: string; name: string; role: string; status: string }[]
}

export interface AdminSubmission {
  id: string
  answer: string
  status: string
  review_comment: string | null
  created_at: string
  team_id: string
  mission_title: string
  team_status: string
  members: string[]
}

export interface AdminQueueEntry {
  user_id: string
  name: string
  username: string | null
  preferred_team_size: number | null
  joined_at: string
}
