import { useCallback, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useParams } from 'react-router-dom'
import { Button } from '../components/ui/Button'
import { Card, SectionTitle } from '../components/ui/Card'
import { CATEGORY_EMOJI, MissionMeta } from '../components/common/MissionCard'
import { haptic, useBackButton } from '../hooks/useTelegram'
import { api, errorCode } from '../services/api'
import { useT, type TKey } from '../i18n'

export function MissionDetails() {
  const t = useT()
  const { id } = useParams()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ['mission', id], queryFn: () => api.mission(id!) })
  const [size, setSize] = useState<number | null>(null)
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
    },
  })

  const m = q.data
  if (!m) return <main className="min-h-dvh px-5 pt-6"><div className="h-64 animate-pulse rounded-3xl bg-surface" /></main>
  const sizes = Array.from({ length: m.max_team_size - m.min_team_size + 1 }, (_, i) => m.min_team_size + i)
  const chosen = size ?? m.optimal_team_size

  return (
    <main className="min-h-dvh px-5 pt-6 pb-safe">
      <div className="girih -mx-5 -mt-6 px-5 pt-6 pb-4">
        <div className="rise flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-teal">
          <span aria-hidden>{CATEGORY_EMOJI[m.category] ?? '⭐'}</span>
          {t(`cat.${m.category}` as TKey)}
        </div>
        <h1 className="rise rise-2 mt-2 font-display text-[26px] leading-tight">{m.title}</h1>
        <div className="rise rise-3 mt-3"><MissionMeta m={m} /></div>
      </div>

      {m.description && <p className="rise rise-3 mt-2 whitespace-pre-line text-[15px] leading-relaxed text-text/90">{m.description}</p>}

      {m.location_name && (
        <>
          <SectionTitle>{t('mission.location')}</SectionTitle>
          <p className="text-[15px]">📍 {m.location_name}</p>
        </>
      )}

      {m.roles.length > 0 && (
        <>
          <SectionTitle>{t('mission.roles')}</SectionTitle>
          <div className="flex flex-wrap gap-2">
            {m.roles.map((r) => (
              <span key={r} className="rounded-full border border-line bg-surface px-3 py-1.5 text-sm">{r}</span>
            ))}
          </div>
        </>
      )}

      {m.safety_rules && (
        <>
          <SectionTitle>{t('mission.rules')}</SectionTitle>
          <Card className="border-gold/20 bg-gold/5 text-sm leading-relaxed whitespace-pre-line">{m.safety_rules}</Card>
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
            className={`rounded-2xl border py-3 font-display text-lg transition ${chosen === n ? 'border-teal bg-teal/15 text-teal' : 'border-line bg-surface'}`}
          >
            {n}
          </button>
        ))}
      </div>
      <p className="mt-2 text-xs text-muted">{t('mission.teamSizeHint')}</p>
      <p className="mt-4 text-xs text-muted">{m.verification_type === 'code' ? t('mission.verifyCode') : t('mission.verifyManual')}</p>

      {join.isError && <p className="mt-3 text-sm text-danger">{t('error.generic')} ({errorCode(join.error)})</p>}
      <div className="mt-6">
        <Button onClick={() => join.mutate()} loading={join.isPending}>{t('mission.join')}</Button>
      </div>
    </main>
  )
}
