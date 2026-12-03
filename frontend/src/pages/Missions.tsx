import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Chip } from '../components/ui/Chip'
import { MissionCard } from '../components/common/MissionCard'
import { api } from '../services/api'
import { useT, type TKey } from '../i18n'

const CATS = ['all', 'adventure', 'mystery', 'creative', 'social', 'knowledge', 'business']

export function Missions() {
  const t = useT()
  const [cat, setCat] = useState('all')
  const q = useQuery({ queryKey: ['missions', cat], queryFn: () => api.missions(cat === 'all' ? undefined : cat) })
  return (
    <main className="min-h-dvh px-6 pt-7 pb-28">
      <h1 className="font-display text-[40px] font-medium leading-none">{t('nav.missions')}</h1>
      <div className="-mx-6 mt-5 flex gap-2 overflow-x-auto px-6 pb-1 [scrollbar-width:none]">
        {CATS.map((c) => (
          <Chip key={c} selected={cat === c} onClick={() => setCat(c)}>
            {t(`cat.${c}` as TKey)}
          </Chip>
        ))}
      </div>
      <div className="mt-5 grid gap-3 md:grid-cols-2">
        {q.isLoading && [0, 1].map((i) => <div key={i} className="h-40 animate-pulse rounded-2xl bg-surface/60" />)}
        {q.data?.map((m) => <MissionCard key={m.id} m={m} />)}
        {q.data && q.data.length === 0 && <p className="py-10 text-center text-sm text-muted">{t('mission.empty')}</p>}
      </div>
    </main>
  )
}
