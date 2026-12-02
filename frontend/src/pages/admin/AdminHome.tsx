import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Segmented } from '../../components/ui/Segmented'
import { StatusPill } from '../../components/common/StatusPill'
import { haptic } from '../../hooks/useTelegram'
import { api, errorCode } from '../../services/api'
import type { AdminSubmission } from '../../types'

// The admin area is an internal tool, so it is Uzbek only.
const MISSION_STATUS: Record<string, string> = { draft: 'Qoralama', published: 'Eʼlon qilingan', closed: 'Yopilgan' }
const STATUS_TONE: Record<string, string> = { draft: 'bg-line text-muted', published: 'bg-teal/15 text-teal', closed: 'bg-danger/15 text-danger' }

export function AdminHome() {
  const [tab, setTab] = useState<'missions' | 'answers' | 'teams'>('missions')
  const stats = useQuery({ queryKey: ['admin', 'analytics'], queryFn: api.admin.analytics, refetchInterval: 20_000 })
  const s = stats.data
  return (
    <main className="min-h-dvh px-5 pt-6 pb-28">
      <h1 className="font-display text-2xl">Admin</h1>
      {s && (
        <div className="mt-4 grid grid-cols-4 gap-2 text-center">
          {[
            ['Foydalanuvchi', s.users],
            ['Navbatda', s.waiting],
            ['Faol jamoa', s.open_teams],
            ['Tekshiruv', s.pending_submissions],
          ].map(([k, v]) => (
            <div key={k} className="rounded-2xl border border-line bg-surface px-1 py-3">
              <p className="font-display text-lg">{v}</p>
              <p className="mt-0.5 text-[10px] text-muted">{k}</p>
            </div>
          ))}
        </div>
      )}
      <div className="mt-5">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: 'missions', label: 'Missiyalar' },
            { value: 'answers', label: s?.pending_submissions ? `Javoblar · ${s.pending_submissions}` : 'Javoblar' },
            { value: 'teams', label: 'Jamoalar' },
          ]}
        />
      </div>
      {tab === 'missions' && <MissionsTab />}
      {tab === 'answers' && <AnswersTab />}
      {tab === 'teams' && <TeamsTab />}
    </main>
  )
}

function MissionsTab() {
  const q = useQuery({ queryKey: ['admin', 'missions'], queryFn: api.admin.missions, refetchInterval: 15_000 })
  return (
    <section className="mt-5 space-y-3">
      <Link to="/admin/missions/new" className="block">
        <Button>+ Yangi missiya</Button>
      </Link>
      {q.data?.map((m) => (
        <Link key={m.id} to={`/admin/missions/${m.id}`} className="block rounded-3xl border border-line bg-surface p-4 active:scale-[0.99]">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate font-display text-[16px]">{m.title}</p>
            <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATUS_TONE[m.status]}`}>{MISSION_STATUS[m.status] ?? m.status}</span>
          </div>
          <p className="mt-1.5 text-xs text-muted">
            👥 {m.min_team_size}–{m.max_team_size} · ⏱ {m.duration_minutes} daq · 🧩 {m.clues.length} clue · {m.verification_type === 'code' ? 'kod' : 'admin tekshiradi'}
          </p>
          <p className="mt-1 text-xs text-teal">Navbatda: {m.queue_count} · Faol jamoalar: {m.open_teams}</p>
        </Link>
      ))}
      {q.data?.length === 0 && <p className="py-6 text-center text-sm text-muted">Hali missiya yoʻq.</p>}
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
      <p className="text-xs text-teal">{s.mission_title}</p>
      <p className="mt-0.5 text-xs text-muted">Jamoa: {s.members.join(', ')} · {new Date(s.created_at).toLocaleString()}</p>
      <p className="mt-3 whitespace-pre-line rounded-2xl bg-ink px-4 py-3 text-[15px]">{s.answer}</p>
      <input
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        placeholder="Izoh (ixtiyoriy, rad etilsa jamoa koʻradi)"
        className="mt-3 w-full rounded-2xl border border-line bg-ink px-4 py-3 text-sm text-text placeholder:text-muted/50 focus:border-teal focus:outline-none"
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
      {q.data?.length === 0 && <p className="py-6 text-center text-sm text-muted">Tekshirilishi kerak boʻlgan javob yoʻq.</p>}
    </section>
  )
}

export function TeamsList({ missionId }: { missionId?: string }) {
  const q = useQuery({ queryKey: ['admin', 'teams', missionId ?? 'all'], queryFn: () => api.admin.teams(missionId), refetchInterval: 15_000 })
  return (
    <div className="space-y-2">
      {q.data?.map((t) => (
        <div key={t.id} className="rounded-2xl border border-line bg-surface p-3.5">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-sm font-medium">{t.mission_title}</p>
            <StatusPill status={t.status} />
          </div>
          <p className="mt-1.5 text-xs text-muted">
            {t.members.map((m) => `${m.name}${t.leader_id === m.user_id ? ' 👑' : ''}${m.status === 'left' ? ' (chiqdi)' : ''}`).join(', ')}
          </p>
          <p className="mt-0.5 text-[11px] text-muted/60">{new Date(t.created_at).toLocaleString()}</p>
        </div>
      ))}
      {q.data?.length === 0 && <p className="py-4 text-center text-sm text-muted">Jamoalar hali yoʻq.</p>}
    </div>
  )
}

function TeamsTab() {
  return (
    <section className="mt-5">
      <TeamsList />
    </section>
  )
}
