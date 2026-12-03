import { useCallback, useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useParams } from 'react-router-dom'
import { Avatar } from '../components/ui/Avatar'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { LevelBadge } from '../components/ui/Logo'
import { Segmented } from '../components/ui/Segmented'
import { StatusPill } from '../components/common/StatusPill'
import { confirmAction } from '../hooks/confirm'
import { fmtDuration, useCountdown } from '../hooks/useCountdown'
import { useTeamSocket } from '../hooks/useTeamSocket'
import { haptic, useBackButton, useMediaQuery } from '../hooks/useTelegram'
import { api, errorCode } from '../services/api'
import { useAuth } from '../store/auth'
import { useT, type TKey } from '../i18n'
import type { ChatMessage, TeamDetail } from '../types'

type Tab = 'team' | 'clues' | 'chat'
const OPEN = ['LEADER_VOTING', 'READY', 'MISSION_ACTIVE', 'SUBMITTED']

export function TeamRoom() {
  const t = useT()
  const { id } = useParams()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [tab, setTab] = useState<Tab>('team')
  const [unread, setUnread] = useState(0)
  // Wide window (e.g. Telegram Desktop full screen): chat stays open next to the team panel.
  const wide = useMediaQuery('(min-width: 1024px)')

  const teamQ = useQuery({ queryKey: ['team', id], queryFn: () => api.team(id!), refetchInterval: 15_000 })
  const msgQ = useQuery({ queryKey: ['messages', id], queryFn: () => api.messages(id!) })

  const back = useCallback(() => navigate('/'), [navigate])
  useBackButton(back)

  const { online } = useTeamSocket(id, (e) => {
    if (e.type === 'new_message' && e.message) {
      const msg = e.message
      qc.setQueryData<ChatMessage[]>(['messages', id], (old) =>
        old ? (old.some((m) => m.id === msg.id) ? old : [...old, msg]) : [msg],
      )
      if (!wide && tab !== 'chat') setUnread((u) => u + 1)
      return
    }
    if (e.type === 'hello' || e.type === 'pong') return
    if (e.type === 'mission_completed') haptic('success')
    qc.invalidateQueries({ queryKey: ['team', id] })
    qc.invalidateQueries({ queryKey: ['messages', id] })
    qc.invalidateQueries({ queryKey: ['playState'] })
  })

  useEffect(() => {
    if (tab === 'chat') setUnread(0)
  }, [tab, msgQ.data?.length])

  const team = teamQ.data
  if (!team) {
    return (
      <main className="min-h-dvh px-5 pt-6">
        {teamQ.isError ? (
          <p className="pt-20 text-center text-sm text-muted">{t('error.generic')} ({errorCode(teamQ.error)})</p>
        ) : (
          <div className="h-40 animate-pulse rounded-3xl bg-surface" />
        )}
      </main>
    )
  }

  const setTeam = (d: TeamDetail) => qc.setQueryData(['team', id], d)

  if (wide) {
    const left: Tab = tab === 'chat' ? 'team' : tab
    return (
      <main className="flex min-h-dvh flex-col">
        <Header team={team} />
        {!online && <p className="bg-gold/10 px-5 py-1.5 text-center text-xs text-gold">{t('team.offline')}</p>}
        <div className="grid flex-1 grid-cols-[minmax(0,1fr)_420px] gap-2">
          <div>
            <div className="px-5 pt-3">
              <Segmented<Tab>
                value={left}
                onChange={setTab}
                options={[
                  { value: 'team', label: t('team.tab.team') },
                  { value: 'clues', label: t('team.tab.clues') },
                ]}
              />
            </div>
            {left === 'team' && <TeamTab team={team} setTeam={setTeam} />}
            {left === 'clues' && <CluesTab team={team} setTeam={setTeam} />}
          </div>
          <aside className="sticky top-3 mr-5 mt-3 flex h-[calc(100dvh-8rem)] flex-col self-start overflow-hidden rounded-3xl border border-line bg-surface/40">
            <p className="border-b border-line px-5 py-3 text-sm font-semibold text-muted">{t('team.tab.chat')}</p>
            <ChatTab team={team} messages={msgQ.data ?? []} panel />
          </aside>
        </div>
      </main>
    )
  }

  return (
    <main className="flex min-h-dvh flex-col">
      <Header team={team} />
      {!online && <p className="bg-gold/10 px-5 py-1.5 text-center text-xs text-gold">{t('team.offline')}</p>}
      <div className="px-5 pt-3">
        <Segmented<Tab>
          value={tab}
          onChange={setTab}
          options={[
            { value: 'team', label: t('team.tab.team') },
            { value: 'clues', label: t('team.tab.clues') },
            { value: 'chat', label: unread ? `${t('team.tab.chat')} · ${unread}` : t('team.tab.chat') },
          ]}
        />
      </div>
      {tab === 'team' && <TeamTab team={team} setTeam={setTeam} />}
      {tab === 'clues' && <CluesTab team={team} setTeam={setTeam} />}
      {tab === 'chat' && <ChatTab team={team} messages={msgQ.data ?? []} />}
    </main>
  )
}

function Header({ team }: { team: TeamDetail }) {
  const t = useT()
  const voteLeft = useCountdown(team.vote.open ? team.vote.deadline : null, team.server_time)
  const missionLeft = useCountdown(team.status === 'MISSION_ACTIVE' ? team.deadline_at : null, team.server_time)
  return (
    <header className="girih px-5 pt-5 pb-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-display text-lg leading-tight">{team.mission.title}</p>
          <div className="mt-1.5"><StatusPill status={team.status} /></div>
        </div>
        {missionLeft !== null && (
          <div className="shrink-0 rounded-2xl border border-teal/30 bg-teal/10 px-3 py-2 text-right">
            <p className="text-[10px] uppercase tracking-wider text-teal/80">{t('team.timeLeft')}</p>
            <p className={`font-display text-lg tabular-nums ${missionLeft < 600 ? 'text-gold' : 'text-teal'}`}>{fmtDuration(missionLeft)}</p>
          </div>
        )}
        {voteLeft !== null && missionLeft === null && (
          <div className="shrink-0 rounded-2xl border border-gold/30 bg-gold/10 px-3 py-2 font-display text-lg tabular-nums text-gold">
            {fmtDuration(voteLeft)}
          </div>
        )}
      </div>
    </header>
  )
}

function MemberRow({ m, right }: { m: TeamDetail['members'][number]; right?: React.ReactNode }) {
  const t = useT()
  return (
    <li className={`flex items-center gap-3 rounded-2xl border border-line bg-surface px-3 py-2.5 ${m.status === 'left' ? 'opacity-40' : ''}`}>
      <Avatar name={m.full_name || m.first_name} src={m.photo_url} size={40} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-medium">
          {m.first_name} {m.is_me && <span className="text-muted">({t('team.you')})</span>} {m.is_leader && <span title={t('team.leader')}>👑</span>}
        </p>
        <p className="truncate text-xs text-teal">{m.role}{m.is_ready && <span className="text-muted"> · ✓ {t('team.isReady')}</span>}</p>
      </div>
      {right}
    </li>
  )
}

function TeamTab({ team, setTeam }: { team: TeamDetail; setTeam: (d: TeamDetail) => void }) {
  const t = useT()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const myId = useAuth((s) => s.user?.id)
  const me = team.members.find((m) => m.is_me)
  const onErr = () => haptic('error')

  const vote = useMutation({ mutationFn: (uid: string) => api.vote(team.id, uid), onSuccess: (d) => { haptic('success'); setTeam(d) }, onError: onErr })
  const ready = useMutation({ mutationFn: () => api.ready(team.id), onSuccess: setTeam, onError: onErr })
  const start = useMutation({ mutationFn: () => api.start(team.id), onSuccess: (d) => { haptic('success'); setTeam(d) }, onError: onErr })
  const leave = useMutation({
    mutationFn: () => api.leaveTeam(team.id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['playState'] })
      navigate('/missions', { replace: true })
    },
  })

  const active = team.members.filter((m) => m.status === 'active')
  const isOpen = OPEN.includes(team.status)

  return (
    <section className="flex-1 px-5 pt-5 pb-safe">
      {team.vote.open && team.is_member && (
        <Card className="rise mb-4 border-gold/25">
          <h2 className="font-display text-lg">{t('team.voteTitle')}</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted">{t('team.voteText')}</p>
          {team.vote.my_vote && <p className="mt-2 text-sm text-teal">✓ {t('team.voted')}</p>}
        </Card>
      )}

      {team.status === 'READY' && team.is_member && (
        <Card className="rise mb-4">
          <h2 className="font-display text-lg">{t('team.readyTitle')}</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted">{t('team.readyText')}</p>
          <div className="mt-4 space-y-2">
            {!me?.is_ready && <Button onClick={() => ready.mutate()} loading={ready.isPending}>{t('team.ready')}</Button>}
            {team.leader_id === myId && (
              <Button variant={me?.is_ready ? 'primary' : 'secondary'} onClick={() => start.mutate()} loading={start.isPending}>
                🚀 {t('team.start')}
              </Button>
            )}
          </div>
        </Card>
      )}

      {team.status === 'MISSION_ACTIVE' && team.is_member && <SubmitCard team={team} setTeam={setTeam} />}

      {team.status === 'SUBMITTED' && (
        <Card className="rise mb-4 border-sky-400/30 text-center">
          <p className="text-3xl">⏳</p>
          <p className="mt-2 text-[15px]">{t('team.pending')}</p>
        </Card>
      )}

      {!isOpen && <ResultCard team={team} />}

      <ul className="space-y-2">
        {team.members.map((m) => (
          <MemberRow
            key={m.user_id}
            m={m}
            right={
              team.vote.open && team.is_member && m.status === 'active' ? (
                <div className="flex items-center gap-2">
                  {team.vote.counts[m.user_id] ? (
                    <span className="text-xs text-gold">{t('team.votes', { n: team.vote.counts[m.user_id] })}</span>
                  ) : null}
                  {!team.vote.my_vote ? (
                    <button
                      type="button"
                      onClick={() => vote.mutate(m.user_id)}
                      disabled={vote.isPending}
                      className="rounded-xl bg-gold/15 px-3 py-2 text-xs font-semibold text-gold active:scale-95"
                    >
                      {t('team.vote')}
                    </button>
                  ) : team.vote.my_vote === m.user_id ? (
                    <span className="text-lg text-gold">✓</span>
                  ) : null}
                </div>
              ) : null
            }
          />
        ))}
      </ul>
      {team.vote.open && <p className="mt-2 text-center text-xs text-muted">{team.vote.voters}/{active.length}</p>}

      {isOpen && team.is_member && (
        <button
          type="button"
          onClick={async () => {
            if (await confirmAction(t('team.leaveConfirm'))) leave.mutate()
          }}
          className="mt-8 w-full py-3 text-sm text-danger/80"
        >
          {t('team.leave')}
        </button>
      )}
    </section>
  )
}

function SubmitCard({ team, setTeam }: { team: TeamDetail; setTeam: (d: TeamDetail) => void }) {
  const t = useT()
  const [answer, setAnswer] = useState('')
  const [wrong, setWrong] = useState(false)
  const submit = useMutation({
    mutationFn: () => api.submit(team.id, answer),
    onSuccess: (r) => {
      setTeam(r.team)
      if (r.result.status === 'rejected') {
        haptic('error')
        setWrong(true)
      } else {
        haptic('success')
        setAnswer('')
      }
    },
    onError: () => haptic('error'),
  })
  const last = team.submissions[0]
  return (
    <Card className="rise mb-4 border-teal/25">
      <h2 className="font-display text-lg">{t('team.submitTitle')}</h2>
      {team.can_submit ? (
        <>
          <input
            value={answer}
            onChange={(e) => {
              setAnswer(e.target.value)
              setWrong(false)
            }}
            maxLength={200}
            placeholder={t('team.submitPlaceholder')}
            className={`mt-3 w-full rounded-2xl border bg-ink px-4 py-3.5 font-display text-lg tracking-wide text-text placeholder:font-sans placeholder:text-sm placeholder:tracking-normal placeholder:text-muted/50 focus:outline-none ${wrong ? 'border-danger' : 'border-line focus:border-teal'}`}
          />
          {wrong && <p className="mt-2 text-sm text-danger">{t('team.wrong')}</p>}
          <div className="mt-3">
            <Button onClick={() => submit.mutate()} disabled={!answer.trim()} loading={submit.isPending}>{t('team.submit')}</Button>
          </div>
        </>
      ) : (
        <p className="mt-2 text-sm leading-relaxed text-muted">{t('team.leaderSubmits')}</p>
      )}
      {team.attempts_left !== null && <p className="mt-3 text-xs text-muted">{t('team.attemptsLeft', { n: team.attempts_left })}</p>}
      {last?.status === 'rejected' && last.review_comment && last.review_comment !== 'wrong_code' && (
        <p className="mt-2 text-sm text-gold">💬 {last.review_comment}</p>
      )}
    </Card>
  )
}

function ResultCard({ team }: { team: TeamDetail }) {
  const t = useT()
  const navigate = useNavigate()
  const user = useAuth((s) => s.user)
  const setUser = useAuth((s) => s.setUser)
  const ok = team.status === 'COMPLETED'
  useEffect(() => {
    if (ok) api.me().then(setUser).catch(() => undefined) // fresh XP and level
  }, [ok, setUser])
  const title = ok ? t('team.completed') : t(({ FAILED: 'team.failed', EXPIRED: 'team.expired', CANCELLED: 'team.cancelled' } as Record<string, TKey>)[team.status] ?? 'team.cancelled')
  return (
    <Card className={`rise mb-5 overflow-hidden text-center ${ok ? 'border-teal/40 bg-gradient-to-b from-teal/15 to-surface' : ''}`}>
      <p className="text-5xl">{ok ? '🏆' : '⌛'}</p>
      <h2 className="mt-3 font-display text-xl">{title}</h2>
      {ok && (
        <div className="mt-4 flex items-center justify-center gap-3">
          <LevelBadge level={user?.level ?? 1} size={52} />
          <p className="font-display text-2xl text-gold">+{team.mission.xp_reward} XP</p>
        </div>
      )}
      <div className="mt-5">
        <Button variant={ok ? 'primary' : 'secondary'} onClick={() => navigate('/missions')}>{t('team.back')}</Button>
      </div>
    </Card>
  )
}

function CluesTab({ team, setTeam }: { team: TeamDetail; setTeam: (d: TeamDetail) => void }) {
  const t = useT()
  const reveal = useMutation({ mutationFn: (cid: string) => api.reveal(team.id, cid), onSuccess: (d) => { haptic('success'); setTeam(d) } })
  const started = !['LEADER_VOTING', 'READY'].includes(team.status)
  return (
    <section className="flex-1 px-5 pt-5 pb-safe">
      <p className="text-[13px] font-medium text-muted">{t('team.myRole')}</p>
      <p className="font-display text-2xl text-teal">{team.my_role ?? '—'}</p>

      <div className="mt-4 space-y-3">
        {team.my_clues.length === 0 && <Card className="text-sm text-muted">{t('team.noClue')}</Card>}
        {team.my_clues.map((c) => (
          <div key={c.id} className="relative overflow-hidden rounded-3xl border border-gold/30 bg-gradient-to-br from-surface-2 to-surface p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-gold">🔐 {c.role}</p>
            {started && c.content ? (
              <>
                <p className="mt-2 whitespace-pre-line text-[15px] leading-relaxed">{c.content}</p>
                {OPEN.includes(team.status) && team.is_member && (
                  c.is_revealed ? (
                    <p className="mt-3 text-xs text-teal">✓ {t('team.shared')}</p>
                  ) : (
                    <button
                      type="button"
                      onClick={() => reveal.mutate(c.id)}
                      className="mt-3 rounded-xl bg-teal/15 px-3 py-2 text-xs font-semibold text-teal active:scale-95"
                    >
                      {t('team.share')}
                    </button>
                  )
                )}
              </>
            ) : (
              <p className="mt-2 select-none text-[15px] text-muted blur-[1px]">{t('team.cluesLocked')}</p>
            )}
          </div>
        ))}
      </div>

      {started && (
        <>
          <h3 className="mb-3 mt-7 text-[13px] font-semibold uppercase tracking-[0.12em] text-muted">{t('team.teamClues')}</h3>
          {team.revealed_clues.length === 0 && <p className="text-sm text-muted">{t('team.noTeamClues')}</p>}
          <div className="space-y-2">
            {team.revealed_clues.map((c) => (
              <div key={c.id} className="rounded-2xl border border-line bg-surface p-4">
                <p className="text-xs text-teal">{c.owner_name} · {c.role}</p>
                <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed">{c.content}</p>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  )
}

function SystemLine({ msg }: { msg: ChatMessage }) {
  const t = useT()
  if (typeof msg.content === 'string') return null
  const { key, params } = msg.content
  const p = Object.fromEntries(Object.entries(params ?? {}).filter(([k]) => k !== 'content')) as Record<string, string | number>
  const text = t(`sys.${key}` as TKey, p)
  return (
    <li className="mx-auto max-w-[85%] text-center">
      <p className="inline-block rounded-2xl bg-surface-2/70 px-3 py-1.5 text-xs leading-relaxed text-muted">{text}</p>
      {key === 'clue_revealed' && params?.content && (
        <p className="mt-1.5 rounded-2xl border border-gold/25 bg-gold/5 px-3 py-2 text-left text-sm leading-relaxed text-text">{String(params.content)}</p>
      )}
    </li>
  )
}

function ChatTab({ team, messages, panel = false }: { team: TeamDetail; messages: ChatMessage[]; panel?: boolean }) {
  const t = useT()
  const myId = useAuth((s) => s.user?.id)
  const qc = useQueryClient()
  const [text, setText] = useState('')
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages.length])

  const send = useMutation({
    mutationFn: (content: string) => api.sendMessage(team.id, content),
    onSuccess: (m) => {
      qc.setQueryData<ChatMessage[]>(['messages', team.id], (old) =>
        old ? (old.some((x) => x.id === m.id) ? old : [...old, m]) : [m],
      )
    },
    onError: (_e, content) => {
      haptic('error')
      setText(content)
    },
  })
  const canWrite = team.is_member && OPEN.includes(team.status)

  return (
    <section className={panel ? 'flex min-h-0 flex-1 flex-col' : 'flex flex-1 flex-col'}>
      <ul className={`flex-1 space-y-3 px-5 pt-4 pb-4 ${panel ? 'overflow-y-auto' : ''}`}>
        {messages.length === 0 && <li className="pt-10 text-center text-sm text-muted">{t('team.chatEmpty')}</li>}
        {messages.map((m) =>
          m.kind === 'system' ? (
            <SystemLine key={m.id} msg={m} />
          ) : (
            <li key={m.id} className={`flex ${m.user_id === myId ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[78%] rounded-2xl px-3.5 py-2 ${m.user_id === myId ? 'rounded-br-md bg-teal text-ink' : 'rounded-bl-md bg-surface-2'}`}>
                {m.user_id !== myId && <p className="mb-0.5 text-[11px] font-semibold text-teal">{m.author_name}</p>}
                <p className="whitespace-pre-line break-words text-[15px] leading-snug">{String(m.content)}</p>
                <p className={`mt-0.5 text-right text-[10px] ${m.user_id === myId ? 'text-ink/60' : 'text-muted'}`}>
                  {new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </p>
              </div>
            </li>
          ),
        )}
        <div ref={end} />
      </ul>
      {canWrite && (
        <form
          className={`flex gap-2 border-t border-line bg-ink/95 px-4 pt-3 backdrop-blur ${panel ? 'pb-3' : 'sticky bottom-0 pb-safe'}`}
          onSubmit={(e) => {
            e.preventDefault()
            const c = text.trim()
            if (!c) return
            setText('')
            send.mutate(c)
          }}
        >
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={1000}
            placeholder={t('team.chatPlaceholder')}
            className="min-w-0 flex-1 rounded-2xl border border-line bg-surface px-4 py-3 text-[15px] text-text placeholder:text-muted/50 focus:border-teal focus:outline-none"
          />
          <button
            type="submit"
            disabled={!text.trim()}
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-teal text-ink disabled:opacity-40"
            aria-label="Send"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M3 20.5 21 12 3 3.5 3 10l12 2-12 2z" /></svg>
          </button>
        </form>
      )}
    </section>
  )
}
