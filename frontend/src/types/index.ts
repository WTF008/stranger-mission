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
  discipline: Discipline
}

export interface Discipline {
  penalty_count: number
  exit_strikes: number
  exits_per_blacklist: number
  blacklist_count: number
  blacklists_before_block: number
  blacklisted_until: string | null
  exit_grace_seconds: number
  exit_penalty_xp: number
  blacklist_minutes: number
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
  my_status: string | null
  my_penalty: { action: 'warning' | 'blacklist' | 'block'; xp_delta: number } | null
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
  mission_id: string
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

export interface AdminUser {
  id: string
  telegram_id: number
  first_name: string
  full_name: string
  username: string | null
  photo_url: string | null
  language_code: string | null
  is_active: boolean
  is_admin: boolean
  city: string | null
  language: string | null
  interests: string[]
  bio: string | null
  xp: number
  level: number
  age_confirmed: boolean
  onboarding_completed: boolean
  created_at: string
  last_login_at: string | null
  block_reason: 'admin' | 'auto' | null
  discipline: Discipline
}

export interface AdminPenalty {
  id: string
  kind: string
  action: 'warning' | 'blacklist' | 'block'
  xp_delta: number
  team_id: string | null
  mission_title: string | null
  created_at: string
}

export interface AdminUserDetail extends AdminUser {
  penalties: AdminPenalty[]
  badges: string[]
  waiting_for: string | null
  teams: { team_id: string; mission_title: string; status: TeamStatus; role: string; member_status: string; is_leader: boolean; created_at: string }[]
}

export interface AdminTeamView {
  id: string
  status: TeamStatus
  mission: { id: string; title: string; answer_code: string | null; verification_type: string }
  leader_id: string | null
  vote_open: boolean
  created_at: string
  started_at: string | null
  deadline_at: string | null
  completed_at: string | null
  members: { user_id: string; name: string; username: string | null; photo_url: string | null; role: string; status: string; is_ready: boolean; is_leader: boolean }[]
  clues: { id: string; role: string; content: string; is_revealed: boolean; owner_name: string }[]
  submissions: { id: string; answer: string; status: string; review_comment: string | null; created_at: string }[]
  messages: ChatMessage[]
}

export interface AdminQueueAll extends AdminQueueEntry {
  mission_id: string
  mission_title: string
}
