import { useCallback } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Avatar } from '../../components/ui/Avatar'
import { Button } from '../../components/ui/Button'
import { Card, SectionTitle } from '../../components/ui/Card'
import { StatusPill } from '../../components/common/StatusPill'
import { confirmAction } from '../../hooks/confirm'
import { haptic, useBackButton } from '../../hooks/useTelegram'
import { fmtDuration, useCountdown } from '../../hooks/useCountdown'
import type { AdminUserDetail } from '../../types'
import { api, errorCode } from '../../services/api'
import { BADGE_UZ, CITY_UZ, Tag, ago, fmtDate } from './common'

const INTEREST_UZ: Record<string, string> = {
  adventure: 'Sarguzasht', mystery: 'Sir-asror', creative: 'Kreativ', social: 'Ijtimoiy', knowledge: 'Bilim',
  business: 'Biznes', photography: 'Fotografiya', technology: 'Texnologiya', history: 'Tarix', sport: 'Sport',
  music: 'Musiqa', art: 'Sanʼat', games: 'Oʻyinlar', travel: 'Sayohat',
}
const LANG_UZ: Record<string, string> = { uz: 'Oʻzbekcha', ru: 'Ruscha', en: 'Inglizcha' }

function Info({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-3 border-b border-line/60 py-2.5 text-sm last:border-0">
      <span className="text-muted">{label}</span>
      <span className="text-right">{value}</span>
    </div>
  )
}

const ACTION_UZ: Record<string, string> = { warning: 'ogohlantirish', blacklist: 'qora roʻyxat', block: 'blok' }

/** Penalties for leaving the app before the mission, and the admin's ways out. */
function Discipline({ u }: { u: AdminUserDetail }) {
  const qc = useQueryClient()
  const d = u.discipline
  const left = useCountdown(d.blacklisted_until)
  const run = useMutation({
    mutationFn: async (kind: 'unblacklist' | 'reset') => {
      if (kind === 'reset' && !(await confirmAction(`${u.first_name}: ogohlantirish va qora roʻyxat hisoblagichlari nolga tushirilsinmi? Jarimalar tarixi qoladi.`))) return null
      return kind === 'unblacklist' ? api.admin.unblacklist(u.id) : api.admin.resetPenalties(u.id)
    },
    onSuccess: (r) => {
      if (!r) return
      haptic('success')
      qc.invalidateQueries({ queryKey: ['admin'] })
    },
    onError: () => haptic('error'),
  })
  if (d.penalty_count === 0 && !d.blacklisted_until && u.block_reason !== 'auto') return null
  return (
    <>
      <SectionTitle>Intizom</SectionTitle>
      <Card className="py-2">
        <Info label="Jarimalar" value={<span className="text-danger">{d.penalty_count}</span>} />
        <Info label="Ogohlantirish" value={`${d.exit_strikes} / ${d.exits_per_blacklist}`} />
        <Info label="Qora roʻyxat" value={`${d.blacklist_count} / ${d.blacklists_before_block}`} />
        {left ? <Info label="Qora roʻyxat tugaydi" value={<span className="font-display text-danger tabular-nums">{fmtDuration(left)}</span>} /> : null}
      </Card>
      <div className="mt-3 space-y-2">
        {left && u.is_active ? <Button variant="secondary" onClick={() => run.mutate('unblacklist')} loading={run.isPending}>Qora roʻyxatdan chiqarish</Button> : null}
        {u.is_active && (d.exit_strikes > 0 || d.blacklist_count > 0) && (
          <Button variant="secondary" onClick={() => run.mutate('reset')} loading={run.isPending}>Hisobni nolga tushirish</Button>
        )}
      </div>
      <div className="mt-3 divide-y divide-text/10 border-y border-text/10">
        {u.penalties.map((p) => (
          <div key={p.id} className="flex items-center justify-between gap-3 py-2.5 text-[13px]">
            <div className="min-w-0">
              <p className="truncate">
                Ilovadan chiqdi{p.mission_title && <>, {p.team_id ? <Link to={`/admin/teams/${p.team_id}`} className="text-accent">{p.mission_title}</Link> : p.mission_title}</>}
              </p>
              <p className="text-[12px] text-muted">{fmtDate(p.created_at)}</p>
            </div>
            <div className="shrink-0 text-right">
              <p className={p.action === 'warning' ? 'text-muted' : 'text-danger'}>{ACTION_UZ[p.action] ?? p.action}</p>
              {p.xp_delta !== 0 && <p className="text-[12px] text-danger">{p.xp_delta} XP</p>}
            </div>
          </div>
        ))}
      </div>
    </>
  )
}

export function AdminUser() {
  const { id } = useParams()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const back = useCallback(() => navigate(-1), [navigate])
  useBackButton(back)
  const q = useQuery({ queryKey: ['admin', 'user', id], queryFn: () => api.admin.user(id!) })
  const toggle = useMutation({
    mutationFn: async () => {
      const u = q.data!
      if (u.is_active) {
        if (!(await confirmAction(`${u.first_name} bloklansinmi? U navbat va jamoadan chiqariladi va ilovaga kira olmaydi.`))) return null
        return api.admin.block(u.id)
      }
      return api.admin.unblock(u.id)
    },
    onSuccess: (r) => {
      if (!r) return
      haptic('success')
      qc.invalidateQueries({ queryKey: ['admin'] })
    },
    onError: () => haptic('error'),
  })

  const u = q.data
  if (!u) return <main className="min-h-dvh px-5 pt-6"><div className="h-48 animate-pulse rounded-3xl bg-surface" /></main>

  return (
    <main className="min-h-dvh px-5 pt-6 pb-safe">
      <div className="flex items-center gap-4">
        <Avatar name={u.full_name || u.first_name} src={u.photo_url} size={64} />
        <div className="min-w-0">
          <p className="truncate font-display text-lg">{u.full_name || u.first_name}</p>
          {u.username && <p className="text-sm text-muted">@{u.username}</p>}
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {u.is_active ? <Tag tone="bg-accent/15 text-accent">Faol</Tag> : <Tag tone="bg-danger/15 text-danger">{u.block_reason === 'auto' ? 'Avtomatik bloklangan' : 'Bloklangan'}</Tag>}
            {u.is_active && u.discipline.blacklisted_until && <Tag tone="bg-danger/15 text-danger">Qora roʻyxatda</Tag>}
            {u.is_admin && <Tag tone="bg-sage/15 text-sage">Admin</Tag>}
            {u.age_confirmed && <Tag>18+ ✓</Tag>}
            {!u.onboarding_completed && <Tag>Onboarding tugamagan</Tag>}
          </div>
        </div>
      </div>

      <Card className="mt-5 py-2">
        <Info label="Telegram ID" value={<span className="font-mono">{u.telegram_id}</span>} />
        <Info label="Shahar" value={u.city ? CITY_UZ[u.city] ?? u.city : '—'} />
        <Info label="Ilova tili" value={u.language ? LANG_UZ[u.language] ?? u.language : '—'} />
        <Info label="Daraja / XP" value={`${u.level} · ${u.xp} XP`} />
        <Info label="Roʻyxatdan oʻtgan" value={fmtDate(u.created_at)} />
        <Info label="Oxirgi kirish" value={ago(u.last_login_at)} />
        {u.waiting_for && <Info label="Navbatda" value={<span className="text-sage">{u.waiting_for}</span>} />}
      </Card>

      {u.interests.length > 0 && (
        <>
          <SectionTitle>Qiziqishlar</SectionTitle>
          <div className="flex flex-wrap gap-2">
            {u.interests.map((i) => <span key={i} className="rounded-full border border-line bg-surface px-3 py-1.5 text-sm">{INTEREST_UZ[i] ?? i}</span>)}
          </div>
        </>
      )}
      {u.bio && (
        <>
          <SectionTitle>Oʻzi haqida</SectionTitle>
          <p className="whitespace-pre-line text-sm leading-relaxed">{u.bio}</p>
        </>
      )}
      {u.badges.length > 0 && (
        <>
          <SectionTitle>Badgeʼlar</SectionTitle>
          <div className="flex flex-wrap gap-2">
            {u.badges.map((b) => <span key={b} className="rounded-full border border-sage/30 bg-sage/10 px-3 py-1.5 text-sm text-sage">{BADGE_UZ[b] ?? b}</span>)}
          </div>
        </>
      )}

      <Discipline u={u} />

      <SectionTitle>Jamoalar tarixi ({u.teams.length})</SectionTitle>
      <div className="space-y-2">
        {u.teams.map((t) => (
          <Link key={t.team_id} to={`/admin/teams/${t.team_id}`} className="block rounded-2xl border border-line bg-surface p-3.5">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-sm font-medium">{t.mission_title}</p>
              <StatusPill status={t.status} />
            </div>
            <p className="mt-1 text-xs text-muted">
              {t.role}{t.is_leader ? ', leader' : ''}{t.member_status === 'left' ? ', chiqib ketgan' : ''}, {fmtDate(t.created_at)}
            </p>
          </Link>
        ))}
        {u.teams.length === 0 && <p className="text-sm text-muted">Hali jamoada qatnashmagan.</p>}
      </div>

      {!u.is_admin && (
        <div className="mt-8">
          <Button variant={u.is_active ? 'secondary' : 'primary'} onClick={() => toggle.mutate()} loading={toggle.isPending}>
            {u.is_active ? 'Bloklash' : 'Blokdan chiqarish'}
          </Button>
          {toggle.isError && <p className="mt-2 text-xs text-danger">{errorCode(toggle.error)}</p>}
        </div>
      )}
    </main>
  )
}
