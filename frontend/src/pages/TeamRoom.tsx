import { useCallback, useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useParams } from 'react-router-dom'
import { Avatar } from '../components/ui/Avatar'
import { Button } from '../components/ui/Button'
import { LevelBadge, LogoMark } from '../components/ui/Logo'
import { Segmented } from '../components/ui/Segmented'
import { StatusPill } from '../components/common/StatusPill'
import { confirmAction } from '../hooks/confirm'
import { fmtDuration, useCountdown } from '../hooks/useCountdown'
import { useTeamSocket } from '../hooks/useTeamSocket'
import { getTelegram, haptic, useBackButton, useMediaQuery } from '../hooks/useTelegram'
import { ExitWarning, KickedNotice } from '../features/discipline/Discipline'
import { api, errorCode } from '../services/api'
import { useAuth } from '../store/auth'
import { useT, type TKey } from '../i18n'
import type { ChatMessage, TeamDetail } from '../types'

type Tab = 'team' | 'clues' | 'chat'
const OPEN = ['LEADER_VOTING', 'READY', 'MISSION_ACTIVE', 'SUBMITTED']
const PRE_MISSION = ['LEADER_VOTING', 'READY']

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

  // Before the mission starts, leaving the app costs a strike: Telegram asks before closing.
  const preMission = Boolean(teamQ.data?.is_member && PRE_MISSION.includes(teamQ.data.status))
  useEffect(() => {
    const tg = getTelegram()
    if (!tg || !preMission) return
    tg.enableClosingConfirmation?.()
    return () => tg.disableClosingConfirmation?.()
  }, [preMission])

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
        {!online && <p className="px-5 py-1.5 text-center text-[12px] text-danger">{t('team.offline')}</p>}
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
          <aside className="sticky top-3 mr-5 mt-3 flex h-[calc(100dvh-8rem)] flex-col self-start overflow-hidden rounded-2xl border border-text/10 bg-surface/40">
            <p className="border-b border-text/10 px-5 py-3 font-display text-[20px] font-medium">{t('team.tab.chat')}</p>
            <ChatTab team={team} messages={msgQ.data ?? []} panel />
          </aside>
        </div>
      </main>
    )
  }

  return (
    <main className="flex min-h-dvh flex-col">
      <Header team={team} />
      {!online && <p className="px-5 py-1.5 text-center text-[12px] text-danger">{t('team.offline')}</p>}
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
    <header className="px-5 pt-5 pb-2">
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-display text-[30px] font-medium leading-none">{team.mission.title}</p>
          <div className="mt-2"><StatusPill status={team.status} /></div>
        </div>
        {(missionLeft !== null || voteLeft !== null) && (
          <div className="shrink-0 text-right">
            <p className="text-[11px] text-muted">{missionLeft !== null ? t('team.timeLeft') : t('team.voteTimer')}</p>
            <p className={`font-display text-[34px] font-medium leading-none tabular-nums ${missionLeft !== null && missionLeft < 600 ? 'text-danger' : 'text-accent'}`}>
              {fmtDuration((missionLeft ?? voteLeft)!)}
            </p>
          </div>
        )}
      </div>
    </header>
  )
}

function MemberRow({ m, right }: { m: TeamDetail['members'][number]; right?: React.ReactNode }) {
  const t = useT()
  return (
    <li className={`flex items-center gap-3 py-3 ${m.status === 'left' ? 'opacity-40' : ''}`}>
      <Avatar name={m.full_name || m.first_name} src={m.photo_url} size={40} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px]">
          {m.first_name} {m.is_me && <span className="text-muted">({t('team.you')})</span>}
          {m.is_leader && <span className="ml-1.5 font-display text-[15px] italic text-accent">{t('team.leaderMark')}</span>}
        </p>
        <p className="truncate font-display text-[15px] italic text-muted">
          {m.role}{m.is_ready && <span className="not-italic text-sage"> — {t('team.isReady')}</span>}
        </p>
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
      {!team.is_member && team.my_penalty && <KickedNotice penalty={team.my_penalty} />}
      {team.is_member && PRE_MISSION.includes(team.status) && <ExitWarning />}
      {team.vote.open && team.is_member && (
        <div className="mb-5">
          <h2 className="font-display text-[26px] font-medium leading-tight">{t('team.voteTitle')}</h2>
          <p className="mt-1.5 text-[14px] leading-relaxed text-muted">{t('team.voteText')}</p>
          {team.vote.my_vote && <p className="mt-2 font-display text-[16px] italic text-accent">{t('team.voted')}</p>}
        </div>
      )}

      {team.status === 'READY' && team.is_member && (
        <div className="mb-5">
          <h2 className="font-display text-[26px] font-medium leading-tight">{t('team.readyTitle')}</h2>
          <p className="mt-1.5 text-[14px] leading-relaxed text-muted">{t('team.readyText')}</p>
          <div className="mt-4 space-y-2">
            {!me?.is_ready && <Button onClick={() => ready.mutate()} loading={ready.isPending}>{t('team.ready')}</Button>}
            {team.leader_id === myId && (
              <Button variant={me?.is_ready ? 'primary' : 'secondary'} onClick={() => start.mutate()} loading={start.isPending}>
                {t('team.start')}
              </Button>
            )}
          </div>
        </div>
      )}

      {team.status === 'MISSION_ACTIVE' && team.is_member && <SubmitCard team={team} setTeam={setTeam} />}

      {team.status === 'SUBMITTED' && (
        <div className="mb-5 flex items-center gap-4 rounded-2xl border border-sage/25 p-5">
          <LogoMark size={44} motion="loop" missing={false} />
          <p className="font-display text-[19px] italic leading-snug text-text/90">{t('team.pending')}</p>
        </div>
      )}

      {!isOpen && !team.my_penalty && <ResultCard team={team} />}

      <ul className="divide-y divide-text/10 border-y border-text/10">
        {team.members.map((m) => (
          <MemberRow
            key={m.user_id}
            m={m}
            right={
              team.vote.open && team.is_member && m.status === 'active' ? (
                <div className="flex items-center gap-2">
                  {team.vote.counts[m.user_id] ? (
                    <span className="text-[12px] text-muted">{t('team.votes', { n: team.vote.counts[m.user_id] })}</span>
                  ) : null}
                  {!team.vote.my_vote ? (
                    <button
                      type="button"
                      onClick={() => vote.mutate(m.user_id)}
                      disabled={vote.isPending}
                      className="rounded-full border border-accent/50 px-3.5 py-1.5 text-[13px] text-accent active:scale-95"
                    >
                      {t('team.vote')}
                    </button>
                  ) : team.vote.my_vote === m.user_id ? (
                    <span className="h-2 w-2 rotate-45 bg-accent" aria-label={t('team.voted')} />
                  ) : null}
                </div>
              ) : null
            }
          />
        ))}
      </ul>
      {team.vote.open && <p className="mt-2 text-right text-[12px] text-muted">{team.vote.voters} / {active.length}</p>}

      {isOpen && team.is_member && (
        <button
          type="button"
          onClick={async () => {
            if (await confirmAction(t('team.leaveConfirm'))) leave.mutate()
          }}
          className="mt-10 w-full py-3 text-[13px] text-muted underline decoration-text/20 underline-offset-4 hover:text-danger"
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
    <div className="mb-6">
      <h2 className="font-display text-[26px] font-medium leading-tight">{t('team.submitTitle')}</h2>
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
            className={`mt-4 w-full border-b bg-transparent px-1 py-3 font-display text-[30px] tracking-[0.12em] text-text placeholder:font-sans placeholder:text-[15px] placeholder:tracking-normal placeholder:text-muted/50 focus:outline-none ${wrong ? 'border-danger' : 'border-text/25 focus:border-accent'}`}
          />
          {wrong && <p className="mt-2 text-sm text-danger">{t('team.wrong')}</p>}
          <div className="mt-3">
            <Button onClick={() => submit.mutate()} disabled={!answer.trim()} loading={submit.isPending}>{t('team.submit')}</Button>
          </div>
        </>
      ) : (
        <p className="mt-2 text-sm leading-relaxed text-muted">{t('team.leaderSubmits')}</p>
      )}
      {team.attempts_left !== null && <p className="mt-3 text-[12px] text-muted">{t('team.attemptsLeft', { n: team.attempts_left })}</p>}
      {last?.status === 'rejected' && last.review_comment && last.review_comment !== 'wrong_code' && (
        <p className="mt-2 border-l border-sage/60 pl-3 font-display text-[16px] italic text-text/85">{last.review_comment}</p>
      )}
    </div>
  )
}

function ResultCard({ team }: { team: TeamDetail }) {
  const t = useT()
  const navigate = useNavigate()
  const user = useAuth((s) => s.user)
  const setUser = useAuth((s) => s.setUser)
  const ok = team.status === 'COMPLETED'
  const play = useQuery({ queryKey: ['playState'], queryFn: api.playState })
  const requeued = team.status === 'CANCELLED' && !team.my_penalty && play.data?.state === 'waiting'
  useEffect(() => {
    if (ok) api.me().then(setUser).catch(() => undefined) // fresh XP and level
  }, [ok, setUser])
  const title = ok ? t('team.completed') : t(({ FAILED: 'team.failed', EXPIRED: 'team.expired', CANCELLED: 'team.cancelled' } as Record<string, TKey>)[team.status] ?? 'team.cancelled')
  return (
    <div className="mb-8 flex flex-col items-center pt-4 text-center">
      <LogoMark size={96} motion="draw" missing={!ok} />
      <h2 className="mt-6 font-display text-[40px] font-medium leading-none">{title}</h2>
      {ok && (
        <div className="mt-5 flex items-center justify-center gap-3">
          <LevelBadge level={user?.level ?? 1} size={52} />
          <p className="font-display text-[34px] font-medium text-accent">+{team.mission.xp_reward} XP</p>
        </div>
      )}
      {requeued && <p className="mt-4 max-w-[32ch] text-[14px] leading-relaxed text-muted">{t('team.disbandedText')}</p>}
      <div className="mt-7 w-full">
        {requeued ? (
          <Button onClick={() => navigate('/queue')}>{t('team.toQueue')}</Button>
        ) : (
          <Button variant={ok ? 'primary' : 'secondary'} onClick={() => navigate('/missions')}>{t('team.back')}</Button>
        )}
      </div>
    </div>
  )
}

/** Wax seal: closed until the mission starts, then broken. */
function Seal({ open }: { open: boolean }) {
  return (
    <div className={`absolute right-5 top-5 flex h-10 w-10 items-center justify-center rounded-full ${open ? 'border border-accent/40' : 'bg-accent-deep shadow-[inset_0_0_0_3px_rgba(224,176,98,0.35)]'}`} aria-hidden>
      <svg width="20" height="20" viewBox="-32 -32 64 64">
        <g fill="none" stroke="#E0B062" strokeWidth="3" strokeOpacity={open ? 0.7 : 0.9}>
          <rect x="-15" y="-15" width="30" height="30" />
          <rect x="-15" y="-15" width="30" height="30" transform="rotate(45)" />
        </g>
      </svg>
    </div>
  )
}

function CluesTab({ team, setTeam }: { team: TeamDetail; setTeam: (d: TeamDetail) => void }) {
  const t = useT()
  const reveal = useMutation({ mutationFn: (cid: string) => api.reveal(team.id, cid), onSuccess: (d) => { haptic('success'); setTeam(d) } })
  const started = !['LEADER_VOTING', 'READY'].includes(team.status)
  return (
    <section className="flex-1 px-5 pt-5 pb-safe">
      <p className="text-[12px] text-muted">{t('team.myRole')}</p>
      <p className="font-display text-[40px] font-medium italic leading-tight text-accent">{team.my_role ?? '—'}</p>

      <div className="mt-4 space-y-3">
        {team.my_clues.length === 0 && <p className="font-display text-[18px] italic text-muted">{t('team.noClue')}</p>}
        {team.my_clues.map((c) => (
          <div key={c.id} className="relative overflow-hidden rounded-2xl border border-accent/20 bg-[linear-gradient(160deg,rgba(236,228,210,0.06),rgba(236,228,210,0.015))] p-6 pr-16">
            <Seal open={Boolean(started && c.content)} />
            <p className="font-display text-[17px] italic text-accent">{c.role}</p>
            {started && c.content ? (
              <>
                <p className="mt-3 whitespace-pre-line font-display text-[21px] leading-[1.35] text-text">{c.content}</p>
                {OPEN.includes(team.status) && team.is_member && (
                  c.is_revealed ? (
                    <p className="mt-4 text-[13px] text-sage">{t('team.shared')}</p>
                  ) : (
                    <button
                      type="button"
                      onClick={() => reveal.mutate(c.id)}
                      className="mt-4 rounded-full border border-accent/50 px-4 py-1.5 text-[13px] text-accent active:scale-95"
                    >
                      {t('team.share')}
                    </button>
                  )
                )}
              </>
            ) : (
              <div className="mt-4 space-y-2.5" aria-label={t('team.cluesLocked')}>
                {[92, 78, 85, 40].map((w, i) => <div key={i} className="h-2.5 rounded-sm bg-text/10" style={{ width: `${w}%` }} />)}
                <p className="pt-2 text-[13px] text-muted">{t('team.cluesLocked')}</p>
              </div>
            )}
          </div>
        ))}
      </div>

      {started && (
        <>
          <h3 className="mb-3 mt-9 font-display text-[22px] font-medium">{t('team.teamClues')}</h3>
          {team.revealed_clues.length === 0 && <p className="text-[14px] text-muted">{t('team.noTeamClues')}</p>}
          <div className="divide-y divide-text/10 border-y border-text/10">
            {team.revealed_clues.map((c) => (
              <div key={c.id} className="py-4">
                <p className="text-[13px] text-muted">{c.owner_name}, <span className="font-display text-[15px] italic text-accent">{c.role}</span></p>
                <p className="mt-1.5 whitespace-pre-line font-display text-[19px] leading-snug">{c.content}</p>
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
      <p className="inline-block px-3 py-1 font-display text-[15px] italic leading-snug text-muted">{text}</p>
      {key === 'clue_revealed' && params?.content && (
        <p className="mt-1.5 rounded-xl border border-accent/20 bg-text/[0.03] px-4 py-3 text-left font-display text-[18px] leading-snug text-text">{String(params.content)}</p>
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
        {messages.length === 0 && <li className="pt-10 text-center font-display text-[18px] italic text-muted">{t('team.chatEmpty')}</li>}
        {messages.map((m) =>
          m.kind === 'system' ? (
            <SystemLine key={m.id} msg={m} />
          ) : (
            <li key={m.id} className={`flex ${m.user_id === myId ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[78%] rounded-2xl px-3.5 py-2 ${m.user_id === myId ? 'rounded-br-sm border border-accent/25 bg-accent/[0.12]' : 'rounded-bl-sm bg-surface-2/80'}`}>
                {m.user_id !== myId && <p className="mb-0.5 text-[12px] text-accent/90">{m.author_name}</p>}
                <p className="whitespace-pre-line break-words text-[15px] leading-snug">{String(m.content)}</p>
                <p className="mt-0.5 text-right text-[10px] text-muted">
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
            className="min-w-0 flex-1 rounded-xl border border-text/15 bg-transparent px-4 py-3 text-[15px] text-text placeholder:text-muted/50 focus:border-accent/70 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!text.trim()}
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-accent text-ink disabled:opacity-30"
            aria-label="Send"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M3 20.5 21 12 3 3.5 3 10l12 2-12 2z" /></svg>
          </button>
        </form>
      )}
    </section>
  )
}
