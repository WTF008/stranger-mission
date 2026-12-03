import { useEffect } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { Button } from '../components/ui/Button'
import { LogoMark } from '../components/ui/Logo'
import { fmtDuration } from '../hooks/useCountdown'
import { haptic } from '../hooks/useTelegram'
import { api } from '../services/api'
import { useT } from '../i18n'

export function Queue() {
  const t = useT()
  const navigate = useNavigate()
  const q = useQuery({ queryKey: ['playState'], queryFn: api.playState, refetchInterval: 4000, staleTime: 0 })
  const s = q.data

  useEffect(() => {
    // act only on data fetched by this screen, never on a stale cached state
    if (!s || !q.isFetchedAfterMount) return
    if (s.state === 'in_team') {
      haptic('success')
      navigate(`/team/${s.team_id}`, { replace: true })
    } else if (s.state === 'idle') navigate('/missions', { replace: true })
  }, [s, q.isFetchedAfterMount, navigate])

  const leave = useMutation({ mutationFn: api.leaveQueue, onSuccess: () => navigate('/missions', { replace: true }) })
  const qi = s?.state === 'waiting' ? s.queue : null
  const fallbackLeft = qi ? Math.max(0, qi.fallback_after_seconds - qi.waited_seconds) : 0

  return (
    <main className="flex min-h-dvh flex-col items-center px-6 pt-16 pb-safe text-center">
      <LogoMark size={128} motion="loop" />
      <h1 className="mt-9 max-w-[12ch] font-display text-[40px] font-medium leading-[1.02]">{t('queue.title')}</h1>
      {qi && <p className="mt-2 font-display text-[18px] italic text-accent">{qi.mission_title}</p>}
      <p className="mt-4 max-w-xs text-[14px] leading-relaxed text-muted">{t('queue.text')}</p>

      {qi && (
        <div className="mt-10 grid w-full max-w-sm grid-cols-2 border-y border-text/10 py-5">
          <div>
            <p className="font-display text-[40px] font-medium leading-none">{qi.current_participants}</p>
            <p className="mt-1.5 text-[12px] text-muted">{t('queue.inQueueLabel')}</p>
          </div>
          <div className="border-l border-text/10">
            <p className="font-display text-[40px] font-medium leading-none tabular-nums">{fmtDuration(qi.waited_seconds)}</p>
            <p className="mt-1.5 text-[12px] text-muted">{t('queue.waitedLabel')}</p>
          </div>
          <p className="col-span-2 mt-5 text-[12px] text-muted">
            {t('queue.need', { n: qi.required_minimum })}
            {fallbackLeft > 0 && qi.current_participants >= qi.required_minimum ? ` · ${t('queue.fallback', { t: fmtDuration(fallbackLeft) })}` : ''}
          </p>
        </div>
      )}

      <p className="mt-8 max-w-xs font-display text-[16px] italic leading-snug text-muted">{t('queue.notify')}</p>
      <div className="mt-auto w-full max-w-sm pt-8">
        <Button variant="secondary" onClick={() => leave.mutate()} loading={leave.isPending}>{t('queue.leave')}</Button>
      </div>
    </main>
  )
}
