import { useEffect, useState } from 'react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { Card, SectionTitle } from '../../components/ui/Card'
import { haptic } from '../../hooks/useTelegram'
import { api, errorCode, type AdminUserFilter } from '../../services/api'
import type { AdminSubmission } from '../../types'
import { FilterChips, StatBox, Tag, TeamRow, UserRow, ago } from './common'

type Tab = 'overview' | 'users' | 'missions' | 'teams' | 'answers'
const MISSION_STATUS: Record<string, [string, string]> = {
  draft: ['Qoralama', 'bg-line text-muted'],
  published: ['Eʼlon qilingan', 'bg-accent/15 text-accent'],
  closed: ['Yopilgan', 'bg-danger/15 text-danger'],
}

export function AdminHome() {
  const [params, setParams] = useSearchParams()
  const tab = (params.get('tab') as Tab) || 'overview'
  const stats = useQuery({ queryKey: ['admin', 'analytics'], queryFn: api.admin.analytics, refetchInterval: 15_000 })
  const pending = stats.data?.pending_submissions ?? 0
  return (
    <main className="min-h-dvh px-5 pt-6 pb-28">
      <h1 className="font-display text-2xl">Admin panel</h1>
      <div className="mt-4">
        <FilterChips<Tab>
          value={tab}
          onChange={(v) => setParams({ tab: v }, { replace: true })}
          options={[
            ['overview', 'Umumiy'],
            ['users', 'Foydalanuvchilar'],
            ['missions', 'Missiyalar'],
            ['teams', 'Jamoalar'],
            ['answers', pending ? `Javoblar · ${pending}` : 'Javoblar'],
          ]}
        />
      </div>
      {tab === 'overview' && <OverviewTab stats={stats.data} />}
      {tab === 'users' && <UsersTab />}
      {tab === 'missions' && <MissionsTab />}
      {tab === 'teams' && <TeamsTab />}
      {tab === 'answers' && <AnswersTab />}
    </main>
  )
}

function OverviewTab({ stats: s }: { stats?: Record<string, number> }) {
  const queue = useQuery({ queryKey: ['admin', 'queueAll'], queryFn: api.admin.queueAll, refetchInterval: 10_000 })
  const openTeams = useQuery({ queryKey: ['admin', 'teams', 'all', 'open'], queryFn: () => api.admin.teams(undefined, 'open'), refetchInterval: 15_000 })
  const recent = useQuery({ queryKey: ['admin', 'users', '', 'all', 'recent'], queryFn: () => api.admin.users('', 'all') })
  return (
    <section className="mt-5">
      {s && (
        <div className="grid grid-cols-4 gap-2">
          <StatBox label="Jami foydalanuvchi" value={s.users} />
          <StatBox label="24 soatda faol" value={s.active_24h} tone="text-accent" />
          <StatBox label="24 soatda yangi" value={s.new_24h} />
          <StatBox label="Profil tayyor" value={s.onboarded} />
          <StatBox label="Navbatda" value={s.waiting} tone={s.waiting ? 'text-sage' : ''} />
          <StatBox label="Faol jamoa" value={s.open_teams} tone={s.open_teams ? 'text-accent' : ''} />
          <StatBox label="Bajarilgan" value={s.completed_teams} />
          <StatBox label="Tekshiruvda" value={s.pending_submissions} tone={s.pending_submissions ? 'text-sage' : ''} />
          <StatBox label="Qora roʻyxatda" value={s.blacklisted ?? 0} tone={s.blacklisted ? 'text-danger' : ''} />
          <StatBox label="24 soatda jarima" value={s.penalties_24h ?? 0} tone={s.penalties_24h ? 'text-danger' : ''} />
          <StatBox label="Bloklangan" value={s.blocked} tone={s.blocked ? 'text-danger' : ''} />
        </div>
      )}

      <SectionTitle>Navbatdagilar ({queue.data?.length ?? 0})</SectionTitle>
      <div className="space-y-2">
        {queue.data?.map((e) => (
          <Link key={e.user_id} to={`/admin/missions/${e.mission_id}`} className="flex items-center justify-between rounded-2xl border border-line bg-surface px-4 py-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{e.name}{e.username && <span className="text-muted"> @{e.username}</span>}</p>
              <p className="truncate text-xs text-accent">{e.mission_title}</p>
            </div>
            <span className="shrink-0 text-xs text-muted">{ago(e.joined_at)}</span>
          </Link>
        ))}
        {queue.data?.length === 0 && <p className="text-sm text-muted">Hozir hech kim navbatda emas.</p>}
      </div>

      <SectionTitle>Faol jamoalar ({openTeams.data?.length ?? 0})</SectionTitle>
      <div className="space-y-2">
        {openTeams.data?.map((t) => <TeamRow key={t.id} t={t} />)}
        {openTeams.data?.length === 0 && <p className="text-sm text-muted">Hozir oʻynayotgan jamoa yoʻq.</p>}
      </div>

      <div className="flex items-baseline justify-between">
        <SectionTitle>Soʻnggi roʻyxatdan oʻtganlar</SectionTitle>
        <Link to="/admin?tab=users" className="text-sm text-accent">Hammasi</Link>
      </div>
      <div className="space-y-2">
        {recent.data?.items.slice(0, 5).map((u) => <UserRow key={u.id} u={u} />)}
      </div>
    </section>
  )
}

function UsersTab() {
  const [q, setQ] = useState('')
  const [debounced, setDebounced] = useState('')
  const [status, setStatus] = useState<AdminUserFilter>('all')
  useEffect(() => {
    const id = setTimeout(() => setDebounced(q), 300)
    return () => clearTimeout(id)
  }, [q])
  const users = useQuery({
    queryKey: ['admin', 'users', debounced, status],
    queryFn: () => api.admin.users(debounced, status),
    placeholderData: keepPreviousData,
  })
  return (
    <section className="mt-5">
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Ism, @username yoki Telegram ID boʻyicha qidirish"
        className="w-full rounded-2xl border border-line bg-surface px-4 py-3 text-[15px] text-text placeholder:text-muted/50 focus:border-accent focus:outline-none"
      />
      <div className="mt-3">
        <FilterChips value={status} onChange={setStatus} options={[['all', 'Hammasi'], ['active', 'Faol'], ['penalized', 'Jarimali'], ['blacklisted', 'Qora roʻyxat'], ['blocked', 'Bloklangan']]} />
      </div>
      <p className="mt-3 text-xs text-muted">Topildi: {users.data?.total ?? '…'}</p>
      <div className="mt-2 space-y-2">
        {users.data?.items.map((u) => <UserRow key={u.id} u={u} />)}
        {users.data?.items.length === 0 && <p className="py-6 text-center text-sm text-muted">Hech kim topilmadi.</p>}
      </div>
    </section>
  )
}

function MissionsTab() {
  const q = useQuery({ queryKey: ['admin', 'missions'], queryFn: api.admin.missions, refetchInterval: 15_000 })
  return (
    <section className="mt-5 space-y-3">
      <Link to="/admin/missions/new" className="block">
        <Button>+ Yangi missiya</Button>
      </Link>
      {q.data?.map((m) => {
        const [label, tone] = MISSION_STATUS[m.status] ?? [m.status, 'bg-line text-muted']
        return (
          <Link key={m.id} to={`/admin/missions/${m.id}`} className="block rounded-3xl border border-line bg-surface p-4 active:scale-[0.99]">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate font-display text-[16px]">{m.title}</p>
              <Tag tone={tone}>{label}</Tag>
            </div>
            <p className="mt-1.5 text-xs text-muted">
              👥 {m.min_team_size}–{m.max_team_size} · ⏱ {m.duration_minutes} daq · 🧩 {m.clues.length} clue · {m.verification_type === 'code' ? `kod: ${m.answer_code}` : 'admin tekshiradi'}
            </p>
            <p className="mt-1 text-xs text-accent">Navbatda: {m.queue_count} · Faol jamoalar: {m.open_teams}</p>
          </Link>
        )
      })}
      {q.data?.length === 0 && <p className="py-6 text-center text-sm text-muted">Hali missiya yoʻq.</p>}
    </section>
  )
}

export function TeamsList({ missionId, status = 'all' }: { missionId?: string; status?: 'all' | 'open' | 'finished' }) {
  const q = useQuery({
    queryKey: ['admin', 'teams', missionId ?? 'all', status],
    queryFn: () => api.admin.teams(missionId, status),
    refetchInterval: 15_000,
  })
  return (
    <div className="space-y-2">
      {q.data?.map((t) => <TeamRow key={t.id} t={t} />)}
      {q.data?.length === 0 && <p className="py-4 text-center text-sm text-muted">Jamoalar yoʻq.</p>}
    </div>
  )
}

function TeamsTab() {
  const [status, setStatus] = useState<'all' | 'open' | 'finished'>('open')
  return (
    <section className="mt-5">
      <FilterChips value={status} onChange={setStatus} options={[['open', 'Oʻynayotgan'], ['finished', 'Tugagan'], ['all', 'Hammasi']]} />
      <div className="mt-3">
        <TeamsList status={status} />
      </div>
    </section>
  )
}

function AnswerCard({ s }: { s: AdminSubmission }) {
  const qc = useQueryClient()
  const [comment, setComment] = useState('')
  const done = () => {
    haptic('success')
    qc.invalidateQueries({ queryKey: ['admin'] })
  }
  const approve = useMutation({ mutationFn: () => api.admin.approve(s.id, comment || undefined), onSuccess: done })
  const reject = useMutation({ mutationFn: () => api.admin.reject(s.id, comment || undefined), onSuccess: done })
  return (
    <Card>
      <Link to={`/admin/teams/${s.team_id}`} className="text-xs text-accent">{s.mission_title}</Link>
      <p className="mt-0.5 text-xs text-muted">Jamoa: {s.members.join(', ')} · {ago(s.created_at)}</p>
      <p className="mt-3 whitespace-pre-line rounded-2xl bg-ink px-4 py-3 text-[15px]">{s.answer}</p>
      <input
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        placeholder="Izoh (ixtiyoriy, rad etilsa jamoa koʻradi)"
        className="mt-3 w-full rounded-2xl border border-line bg-ink px-4 py-3 text-sm text-text placeholder:text-muted/50 focus:border-accent focus:outline-none"
      />
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button variant="secondary" onClick={() => reject.mutate()} loading={reject.isPending}>Rad etish</Button>
        <Button onClick={() => approve.mutate()} loading={approve.isPending}>Tasdiqlash</Button>
      </div>
      {(approve.isError || reject.isError) && <p className="mt-2 text-xs text-danger">{errorCode(approve.error ?? reject.error)}</p>}
    </Card>
  )
}

function AnswersTab() {
  const q = useQuery({ queryKey: ['admin', 'submissions'], queryFn: api.admin.submissions, refetchInterval: 10_000 })
  return (
    <section className="mt-5 space-y-3">
      {q.data?.map((s) => <AnswerCard key={s.id} s={s} />)}
      {q.data?.length === 0 && (
        <p className="py-6 text-center text-sm leading-relaxed text-muted">
          Tekshirilishi kerak boʻlgan javob yoʻq.<br />«Admin tekshiradi» turidagi missiyalar javoblari shu yerga tushadi.
        </p>
      )}
    </section>
  )
}
