import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Chip } from '../../components/ui/Chip'
import { Avatar } from '../../components/ui/Avatar'
import { StatusPill } from '../../components/common/StatusPill'
import type { AdminTeam, AdminUser } from '../../types'

// Admin area is an internal tool: Uzbek only.

export const CITY_UZ: Record<string, string> = {
  bukhara: 'Buxoro', tashkent: 'Toshkent', samarkand: 'Samarqand', navoi: 'Navoiy', khiva: 'Xiva', other: 'Boshqa',
}
export const BADGE_UZ: Record<string, string> = {
  FIRST_MISSION: 'Birinchi missiya', STRANGER_FRIEND: 'Stranger Friend', PERFECT_TEAM: 'Perfect Team', TEAM_LEADER: 'Team Leader',
}

export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('uz-UZ', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
}

export function ago(iso: string | null | undefined): string {
  if (!iso) return '—'
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000))
  if (s < 60) return `${s} soniya oldin`
  if (s < 3600) return `${Math.floor(s / 60)} daqiqa oldin`
  if (s < 86400) return `${Math.floor(s / 3600)} soat oldin`
  return `${Math.floor(s / 86400)} kun oldin`
}

export function StatBox({ label, value, tone = '' }: { label: string; value: ReactNode; tone?: string }) {
  return (
    <div className="rounded-2xl border border-line bg-surface px-2 py-3 text-center">
      <p className={`font-display text-xl ${tone}`}>{value}</p>
      <p className="mt-0.5 text-[11px] leading-tight text-muted">{label}</p>
    </div>
  )
}

export function FilterChips<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: [T, string][] }) {
  return (
    <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
      {options.map(([v, l]) => (
        <Chip key={v} selected={value === v} onClick={() => onChange(v)}>{l}</Chip>
      ))}
    </div>
  )
}

export function Tag({ children, tone = 'bg-line text-muted' }: { children: ReactNode; tone?: string }) {
  return <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${tone}`}>{children}</span>
}

export function UserRow({ u }: { u: AdminUser }) {
  return (
    <Link to={`/admin/users/${u.id}`} className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-3 py-3 active:scale-[0.99]">
      <Avatar name={u.full_name || u.first_name} src={u.photo_url} size={42} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-medium">
          {u.full_name || u.first_name} {u.username && <span className="text-sm text-muted">@{u.username}</span>}
        </p>
        <p className="mt-0.5 truncate text-xs text-muted">
          {u.city ? CITY_UZ[u.city] ?? u.city : 'shahar yoʻq'} · Daraja {u.level} · {u.xp} XP · {ago(u.last_login_at)}
        </p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        {!u.is_active && <Tag tone="bg-danger/15 text-danger">{u.block_reason === 'auto' ? 'Avto-blok' : 'Bloklangan'}</Tag>}
        {u.is_active && u.discipline?.blacklisted_until && <Tag tone="bg-danger/15 text-danger">Qora roʻyxat</Tag>}
        {u.discipline?.penalty_count > 0 && <span className="text-[11px] text-danger/80">jarima: {u.discipline.penalty_count}</span>}
        {u.is_admin && <Tag tone="bg-sage/15 text-sage">Admin</Tag>}
        {u.is_active && !u.onboarding_completed && <Tag>Onboarding</Tag>}
      </div>
    </Link>
  )
}

export function TeamRow({ t }: { t: AdminTeam }) {
  return (
    <Link to={`/admin/teams/${t.id}`} className="block rounded-2xl border border-line bg-surface p-3.5 active:scale-[0.99]">
      <div className="flex items-center justify-between gap-2">
        <p className="truncate text-sm font-medium">{t.mission_title}</p>
        <StatusPill status={t.status} />
      </div>
      <p className="mt-1.5 text-xs text-muted">
        {t.members.map((m) => `${m.name}${t.leader_id === m.user_id ? ' (leader)' : ''}${m.status === 'left' ? ' (chiqdi)' : ''}`).join(', ')}
      </p>
      <p className="mt-0.5 text-[11px] text-muted/60">{fmtDate(t.created_at)}</p>
    </Link>
  )
}
