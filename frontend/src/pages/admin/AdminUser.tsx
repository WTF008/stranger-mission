import { useCallback } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Avatar } from '../../components/ui/Avatar'
import { Button } from '../../components/ui/Button'
import { Card, SectionTitle } from '../../components/ui/Card'
import { StatusPill } from '../../components/common/StatusPill'
import { confirmAction } from '../../hooks/confirm'
import { haptic, useBackButton } from '../../hooks/useTelegram'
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
            {u.is_active ? <Tag tone="bg-teal/15 text-teal">Faol</Tag> : <Tag tone="bg-danger/15 text-danger">Bloklangan</Tag>}
            {u.is_admin && <Tag tone="bg-gold/15 text-gold">Admin</Tag>}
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
        {u.waiting_for && <Info label="Navbatda" value={<span className="text-gold">{u.waiting_for}</span>} />}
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
            {u.badges.map((b) => <span key={b} className="rounded-full border border-gold/30 bg-gold/10 px-3 py-1.5 text-sm text-gold">{BADGE_UZ[b] ?? b}</span>)}
          </div>
        </>
      )}

      <SectionTitle>Jamoalar tarixi ({u.teams.length})</SectionTitle>
      <div className="space-y-2">
        {u.teams.map((t) => (
          <Link key={t.team_id} to={`/admin/teams/${t.team_id}`} className="block rounded-2xl border border-line bg-surface p-3.5">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-sm font-medium">{t.mission_title}</p>
              <StatusPill status={t.status} />
            </div>
            <p className="mt-1 text-xs text-muted">
              {t.role}{t.is_leader ? ' · 👑 Leader' : ''}{t.member_status === 'left' ? ' · chiqib ketgan' : ''} · {fmtDate(t.created_at)}
            </p>
          </Link>
        ))}
        {u.teams.length === 0 && <p className="text-sm text-muted">Hali jamoada qatnashmagan.</p>}
      </div>

      {!u.is_admin && (
        <div className="mt-8">
          <Button variant={u.is_active ? 'secondary' : 'primary'} onClick={() => toggle.mutate()} loading={toggle.isPending}>
            {u.is_active ? '⛔ Bloklash' : 'Blokdan chiqarish'}
          </Button>
          {toggle.isError && <p className="mt-2 text-xs text-danger">{errorCode(toggle.error)}</p>}
        </div>
      )}
    </main>
  )
}
