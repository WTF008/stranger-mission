import { useCallback, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useParams } from 'react-router-dom'
import { Button } from '../components/ui/Button'
import { SectionTitle } from '../components/ui/Card'
import { MissionMeta } from '../components/common/MissionCard'
import { haptic, useBackButton } from '../hooks/useTelegram'
import { api, errorCode } from '../services/api'
import { BlacklistNotice, useBlacklistLeft } from '../features/discipline/Discipline'
import { useAuth } from '../store/auth'
import { useT, type TKey } from '../i18n'

export function MissionDetails() {
  const t = useT()
  const { id } = useParams()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ['mission', id], queryFn: () => api.mission(id!) })
  const [size, setSize] = useState<number | null>(null)
  const setUser = useAuth((s) => s.setUser)
  const blacklisted = useBlacklistLeft() > 0
  const back = useCallback(() => navigate('/missions'), [navigate])
  useBackButton(back)

  const join = useMutation({
    mutationFn: () => api.join(id!, size ?? undefined),
    onSuccess: (s) => {
      haptic('success')
      qc.setQueryData(['playState'], s)
      if (s.state === 'in_team') navigate(`/team/${s.team_id}`, { replace: true })
      else navigate('/queue', { replace: true })
    },
    onError: (e) => {
      haptic('error')
      if (errorCode(e) === 'ALREADY_IN_TEAM' || errorCode(e) === 'ALREADY_IN_QUEUE') navigate('/play')
      if (errorCode(e) === 'BLACKLISTED') api.me().then(setUser).catch(() => undefined)
    },
  })

  const m = q.data
  if (!m) return <main className="min-h-dvh px-6 pt-7"><div className="h-64 animate-pulse rounded-2xl bg-surface/60" /></main>
  const sizes = Array.from({ length: m.max_team_size - m.min_team_size + 1 }, (_, i) => m.min_team_size + i)
  const chosen = size ?? m.optimal_team_size

  return (
    <main className="min-h-dvh px-6 pt-7 pb-safe">
      <p className="font-display text-[16px] italic text-accent">{t(`cat.${m.category}` as TKey)}</p>
      <h1 className="mt-1 font-display text-[48px] font-medium leading-[0.98]">{m.title}</h1>
      <div className="mt-4"><MissionMeta m={m} /></div>

      {m.description && <p className="mt-6 whitespace-pre-line text-[15px] leading-[1.7] text-text/90">{m.description}</p>}

      {m.location_name && (
        <>
          <SectionTitle>{t('mission.location')}</SectionTitle>
          <p className="text-[15px] text-text/90">{m.location_name}</p>
        </>
      )}

      {m.roles.length > 0 && (
        <>
          <SectionTitle>{t('mission.roles')}</SectionTitle>
          <div className="flex flex-wrap gap-2">
            {m.roles.map((r) => (
              <span key={r} className="rounded-full border border-text/15 px-3 py-1 font-display text-[16px] italic text-text/90">{r}</span>
            ))}
          </div>
        </>
      )}

      {m.safety_rules && (
        <>
          <SectionTitle>{t('mission.rules')}</SectionTitle>
          <p className="border-l border-accent/50 pl-4 text-[14px] leading-relaxed whitespace-pre-line text-text/85">{m.safety_rules}</p>
        </>
      )}

      <SectionTitle>{t('mission.teamSize')}</SectionTitle>
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${sizes.length}, 1fr)` }}>
        {sizes.map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => {
              haptic('select')
              setSize(n)
            }}
            className={`rounded-xl border py-2.5 font-display text-[24px] transition ${chosen === n ? 'border-accent/70 bg-accent/10 text-accent' : 'border-text/15 text-text/80'}`}
          >
            {n}
          </button>
        ))}
      </div>
      <p className="mt-2 text-xs text-muted">{t('mission.teamSizeHint')}</p>
      <p className="mt-4 text-xs text-muted">{m.verification_type === 'code' ? t('mission.verifyCode') : t('mission.verifyManual')}</p>

      {join.isError && errorCode(join.error) !== 'BLACKLISTED' && <p className="mt-3 text-sm text-danger">{t('error.generic')} ({errorCode(join.error)})</p>}
      <div className="mt-6">
        {blacklisted ? <BlacklistNotice compact /> : <Button onClick={() => join.mutate()} loading={join.isPending}>{t('mission.join')}</Button>}
      </div>
    </main>
  )
}
