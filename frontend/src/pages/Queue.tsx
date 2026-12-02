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
    <main className="girih flex min-h-dvh flex-col items-center px-6 pt-16 pb-safe text-center">
      <div className="relative">
        <span className="absolute inset-0 animate-ping rounded-full bg-teal/10" />
        <LogoMark size={110} spinning />
      </div>
      <h1 className="mt-8 font-display text-2xl">{t('queue.title')}</h1>
      {qi && <p className="mt-1 text-sm text-teal">{qi.mission_title}</p>}
      <p className="mt-3 max-w-xs text-[15px] leading-relaxed text-muted">{t('queue.text')}</p>

      {qi && (
        <div className="mt-8 grid w-full max-w-sm grid-cols-2 gap-3">
          <div className="rounded-2xl border border-line bg-surface p-4">
            <p className="font-display text-2xl">{qi.current_participants}</p>
            <p className="mt-1 text-xs text-muted">{t('queue.inQueueLabel')}</p>
          </div>
          <div className="rounded-2xl border border-line bg-surface p-4">
            <p className="font-display text-2xl">{fmtDuration(qi.waited_seconds)}</p>
            <p className="mt-1 text-xs text-muted">{t('queue.waitedLabel')}</p>
          </div>
          <p className="col-span-2 text-xs text-muted">
            {t('queue.need', { n: qi.required_minimum })}
            {fallbackLeft > 0 && qi.current_participants >= qi.required_minimum ? ` · ${t('queue.fallback', { t: fmtDuration(fallbackLeft) })}` : ''}
          </p>
        </div>
      )}

      <p className="mt-8 max-w-xs text-xs leading-relaxed text-muted/80">{t('queue.notify')}</p>
      <div className="mt-auto w-full max-w-sm pt-8">
        <Button variant="secondary" onClick={() => leave.mutate()} loading={leave.isPending}>{t('queue.leave')}</Button>
      </div>
    </main>
  )
}
