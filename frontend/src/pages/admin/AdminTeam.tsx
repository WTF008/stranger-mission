import { useCallback, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Avatar } from '../../components/ui/Avatar'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { StatusPill } from '../../components/common/StatusPill'
import { confirmAction } from '../../hooks/confirm'
import { haptic, useBackButton } from '../../hooks/useTelegram'
import { api, errorCode } from '../../services/api'
import { translate, type TKey } from '../../i18n'
import type { ChatMessage } from '../../types'
import { FilterChips, Tag, fmtDate } from './common'

const OPEN = ['LEADER_VOTING', 'READY', 'MISSION_ACTIVE', 'SUBMITTED']
const SUB_UZ: Record<string, [string, string]> = {
  pending: ['Kutilmoqda', 'bg-sage/15 text-sage'],
  approved: ['Qabul qilindi', 'bg-accent/15 text-accent'],
  rejected: ['Rad etildi', 'bg-danger/15 text-danger'],
}

function messageText(m: ChatMessage): string {
  if (typeof m.content === 'string') return m.content
  const { key, params } = m.content
  const p = Object.fromEntries(Object.entries(params ?? {}).filter(([k]) => k !== 'content')) as Record<string, string | number>
  return translate('uz', `sys.${key}` as TKey, p) + (params?.content ? ` «${params.content}»` : '')
}

export function AdminTeam() {
  const { id } = useParams()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const back = useCallback(() => navigate(-1), [navigate])
  useBackButton(back)
  const [tab, setTab] = useState<'members' | 'clues' | 'chat' | 'answers'>('members')
  const q = useQuery({ queryKey: ['admin', 'team', id], queryFn: () => api.admin.team(id!), refetchInterval: 5000 })
  const cancel = useMutation({
    mutationFn: async () => {
      if (!(await confirmAction('Jamoa bekor qilinsinmi? Missiya toʻxtaydi, aʼzolar boshqa missiyaga yozila oladi.'))) return false
      await api.admin.cancelTeam(id!)
      return true
    },
    onSuccess: (ok) => {
      if (!ok) return
      haptic('success')
      qc.invalidateQueries({ queryKey: ['admin'] })
    },
    onError: () => haptic('error'),
  })

  const t = q.data
  if (!t) return <main className="min-h-dvh px-5 pt-6"><div className="h-48 animate-pulse rounded-3xl bg-surface" /></main>

  return (
    <main className="min-h-dvh px-5 pt-6 pb-safe">
      <Link to={`/admin/missions/${t.mission.id}`} className="text-xs text-accent">{t.mission.title}</Link>
      <div className="mt-1 flex items-center gap-2">
        <h1 className="font-display text-xl">Jamoa</h1>
        <StatusPill status={t.status} />
        {t.vote_open && <Tag tone="bg-sage/15 text-sage">Ovoz berish</Tag>}
      </div>
      <Card className="mt-4 py-2 text-sm">
        {[
          ['Tuzilgan', fmtDate(t.created_at)],
          ['Boshlangan', fmtDate(t.started_at)],
          ['Tugash muddati', fmtDate(t.deadline_at)],
          ['Yakunlangan', fmtDate(t.completed_at)],
          ['Javob kodi', t.mission.verification_type === 'code' ? t.mission.answer_code ?? '—' : 'admin tekshiradi'],
        ].map(([k, v]) => (
          <div key={k} className="flex justify-between border-b border-line/60 py-2 last:border-0">
            <span className="text-muted">{k}</span><span>{v}</span>
          </div>
        ))}
      </Card>

      <div className="mt-5">
        <FilterChips
          value={tab}
          onChange={setTab}
          options={[
            ['members', `Aʼzolar (${t.members.length})`],
            ['clues', `Clueʼlar (${t.clues.length})`],
            ['chat', `Chat (${t.messages.filter((m) => m.kind === 'text').length})`],
            ['answers', `Javoblar (${t.submissions.length})`],
          ]}
        />
      </div>

      {tab === 'members' && (
        <ul className="mt-3 space-y-2">
          {t.members.map((m) => (
            <li key={m.user_id}>
              <Link to={`/admin/users/${m.user_id}`} className={`flex items-center gap-3 rounded-2xl border border-line bg-surface px-3 py-2.5 ${m.status === 'left' ? 'opacity-50' : ''}`}>
                <Avatar name={m.name} src={m.photo_url} size={40} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-medium">{m.name} {m.is_leader && <span className="font-display italic text-accent">leader</span>}</p>
                  <p className="text-xs text-accent">{m.role}{m.is_ready ? <span className="text-muted"> · tayyor</span> : null}</p>
                </div>
                <Tag tone={m.status === 'active' ? 'bg-accent/15 text-accent' : m.status === 'left' ? 'bg-danger/15 text-danger' : 'bg-line text-muted'}>
                  {m.status === 'active' ? 'faol' : m.status === 'left' ? 'chiqdi' : 'tugatdi'}
                </Tag>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {tab === 'clues' && (
        <div className="mt-3 space-y-2">
          {t.clues.map((c) => (
            <div key={c.id} className="rounded-2xl border border-line bg-surface p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[13px] text-muted"><span className="font-display text-[15px] italic text-accent">{c.role}</span>, {c.owner_name}</p>
                {c.is_revealed ? <Tag tone="bg-accent/15 text-accent">koʻrsatilgan</Tag> : <Tag>yashirin</Tag>}
              </div>
              <p className="mt-1.5 text-sm leading-relaxed">{c.content}</p>
            </div>
          ))}
        </div>
      )}

      {tab === 'chat' && (
        <ul className="mt-3 space-y-2">
          {t.messages.map((m) => (
            <li key={m.id} className={m.kind === 'system' ? 'text-center' : ''}>
              {m.kind === 'system' ? (
                <p className="inline-block rounded-2xl bg-surface-2/70 px-3 py-1.5 text-xs text-muted">{messageText(m)}</p>
              ) : (
                <div className="rounded-2xl bg-surface-2 px-3.5 py-2">
                  <p className="text-[11px] font-semibold text-accent">{m.author_name} · {new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
                  <p className="whitespace-pre-line break-words text-[15px]">{messageText(m)}</p>
                </div>
              )}
            </li>
          ))}
          {t.messages.length === 0 && <p className="text-sm text-muted">Xabarlar yoʻq.</p>}
        </ul>
      )}

      {tab === 'answers' && (
        <div className="mt-3 space-y-2">
          {t.submissions.map((s) => {
            const [label, tone] = SUB_UZ[s.status] ?? [s.status, 'bg-line text-muted']
            return (
              <div key={s.id} className="rounded-2xl border border-line bg-surface p-4">
                <div className="flex items-center justify-between">
                  <Tag tone={tone}>{label}</Tag>
                  <span className="text-xs text-muted">{fmtDate(s.created_at)}</span>
                </div>
                <p className="mt-2 text-[15px]">{s.answer}</p>
                {s.review_comment && s.review_comment !== 'wrong_code' && <p className="mt-1 text-xs text-sage">💬 {s.review_comment}</p>}
              </div>
            )
          })}
          {t.submissions.length === 0 && <p className="text-sm text-muted">Hali javob topshirilmagan.</p>}
        </div>
      )}

      {OPEN.includes(t.status) && (
        <div className="mt-8">
          <Button variant="secondary" onClick={() => cancel.mutate()} loading={cancel.isPending}>⛔ Jamoani bekor qilish</Button>
          {cancel.isError && <p className="mt-2 text-xs text-danger">{errorCode(cancel.error)}</p>}
        </div>
      )}
    </main>
  )
}
