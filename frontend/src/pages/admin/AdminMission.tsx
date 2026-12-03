import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useParams } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { Card, SectionTitle } from '../../components/ui/Card'
import { haptic, useBackButton } from '../../hooks/useTelegram'
import { api, errorCode } from '../../services/api'
import type { AdminMission, MissionInput } from '../../types'
import { TeamsList } from './AdminHome'

const EMPTY: MissionInput = {
  title: '', description: '', category: 'mystery', difficulty: 'medium', city: 'bukhara', location_name: '',
  latitude: null, longitude: null, min_team_size: 2, optimal_team_size: 4, max_team_size: 6, duration_minutes: 60,
  xp_reward: 100, verification_type: 'code', answer_code: '', max_attempts: 5,
  safety_rules: 'Faqat jamoat joylarida harakatlaning. Yoʻl harakati qoidalariga rioya qiling.',
  clues: [{ role: 'Navigator', content: '' }, { role: 'Detective', content: '' }],
}

const CATS = [['adventure', 'Sarguzasht'], ['mystery', 'Sir-asror'], ['creative', 'Kreativ'], ['social', 'Ijtimoiy'], ['knowledge', 'Bilim'], ['business', 'Biznes']]
const DIFFS = [['easy', 'Oson'], ['medium', 'Oʻrta'], ['hard', 'Qiyin']]
const CITIES = [['bukhara', 'Buxoro'], ['tashkent', 'Toshkent'], ['samarkand', 'Samarqand'], ['navoi', 'Navoiy'], ['khiva', 'Xiva'], ['other', 'Boshqa']]
const ERRORS: Record<string, string> = {
  VALIDATION_ERROR: 'Maydonlarni tekshiring: sarlavha kamida 3 belgi, jamoa hajmi min ≤ optimal ≤ max, kod tekshiruvida javob kodi majburiy, har bir clue toʻldirilgan boʻlsin.',
  MISSION_HAS_ACTIVE_TEAMS: 'Hozir bu missiyada jamoalar oʻynayapti: clue qoʻshish yoki oʻchirish mumkin emas, faqat matnini tahrirlash mumkin.',
  NOT_ENOUGH_PLAYERS: 'Navbatda yetarli odam yoʻq.',
}

function toInput(m: AdminMission): MissionInput {
  const { title, description, category, difficulty, city, location_name, latitude, longitude, min_team_size,
    optimal_team_size, max_team_size, duration_minutes, xp_reward, verification_type, answer_code, max_attempts,
    safety_rules, clues } = m
  return { title, description, category, difficulty, city, location_name, latitude, longitude, min_team_size,
    optimal_team_size, max_team_size, duration_minutes, xp_reward, verification_type, answer_code: answer_code ?? '',
    max_attempts, safety_rules, clues: clues.map((c) => ({ id: c.id, role: c.role, content: c.content })) }
}

const inputCls = 'w-full rounded-2xl border border-line bg-surface px-4 py-3 text-[15px] text-text placeholder:text-muted/50 focus:border-accent focus:outline-none'

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[13px] font-medium text-muted">{label}</span>
      {children}
    </label>
  )
}

function Select({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: string[][] }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} className={inputCls}>
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  )
}

function NumberInput({ value, onChange, min, max }: { value: number; onChange: (n: number) => void; min: number; max: number }) {
  return <input type="number" inputMode="numeric" min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} className={inputCls} />
}

export function AdminMissionEdit() {
  const { id } = useParams()
  const isNew = !id || id === 'new'
  const navigate = useNavigate()
  const qc = useQueryClient()
  const back = useCallback(() => navigate('/admin'), [navigate])
  useBackButton(back)

  const q = useQuery({ queryKey: ['admin', 'mission', id], queryFn: () => api.admin.mission(id!), enabled: !isNew, refetchInterval: 10_000 })
  const [form, setForm] = useState<MissionInput>(EMPTY)
  const [loaded, setLoaded] = useState(isNew)
  const [msg, setMsg] = useState<string | null>(null)
  useEffect(() => {
    if (q.data && !loaded) {
      setForm(toInput(q.data))
      setLoaded(true)
    }
  }, [q.data, loaded])

  const set = <K extends keyof MissionInput>(k: K, v: MissionInput[K]) => setForm((f) => ({ ...f, [k]: v }))
  const fail = (e: unknown) => {
    haptic('error')
    setMsg(ERRORS[errorCode(e)] ?? `Xato: ${errorCode(e)}`)
  }
  const refresh = (m: AdminMission) => {
    qc.setQueryData(['admin', 'mission', m.id], m)
    qc.invalidateQueries({ queryKey: ['admin', 'missions'] })
  }

  const save = useMutation({
    mutationFn: () => {
      const body = { ...form, answer_code: form.verification_type === 'code' ? form.answer_code : null }
      return isNew ? api.admin.create(body) : api.admin.update(id!, body)
    },
    onSuccess: (m) => {
      haptic('success')
      refresh(m)
      setForm(toInput(m))
      setMsg('Saqlandi ✓')
      if (isNew) navigate(`/admin/missions/${m.id}`, { replace: true })
    },
    onError: fail,
  })
  const publish = useMutation({ mutationFn: () => api.admin.publish(id!), onSuccess: (m) => { refresh(m); setMsg('Eʼlon qilindi ✓') }, onError: fail })
  const close = useMutation({ mutationFn: () => api.admin.close(id!), onSuccess: (m) => { refresh(m); setMsg('Yopildi') }, onError: fail })
  const queue = useQuery({ queryKey: ['admin', 'queue', id], queryFn: () => api.admin.queue(id!), enabled: !isNew, refetchInterval: 5000 })
  const matchNow = useMutation({
    mutationFn: () => api.admin.matchNow(id!),
    onSuccess: (r) => {
      haptic('success')
      setMsg(`${r.teams_formed} ta jamoa tuzildi`)
      qc.invalidateQueries({ queryKey: ['admin'] })
    },
    onError: fail,
  })

  if (!loaded) return <main className="min-h-dvh px-5 pt-6"><div className="h-64 animate-pulse rounded-3xl bg-surface" /></main>
  const status = q.data?.status

  return (
    <main className="min-h-dvh px-5 pt-6 pb-safe">
      <h1 className="font-display text-2xl">{isNew ? 'Yangi missiya' : 'Missiyani tahrirlash'}</h1>
      {status && <p className="mt-1 text-sm text-muted">Holati: {status === 'published' ? 'eʼlon qilingan' : status === 'closed' ? 'yopilgan' : 'qoralama'}</p>}

      <div className="mt-5 space-y-4">
        <Field label="Sarlavha"><input className={inputCls} value={form.title} maxLength={200} onChange={(e) => set('title', e.target.value)} placeholder="Hidden Bukhara" /></Field>
        <Field label="Tavsif"><textarea className={`${inputCls} resize-none`} rows={4} value={form.description} maxLength={5000} onChange={(e) => set('description', e.target.value)} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Kategoriya"><Select value={form.category} onChange={(v) => set('category', v)} options={CATS} /></Field>
          <Field label="Qiyinlik"><Select value={form.difficulty} onChange={(v) => set('difficulty', v)} options={DIFFS} /></Field>
          <Field label="Shahar"><Select value={form.city} onChange={(v) => set('city', v)} options={CITIES} /></Field>
          <Field label="Davomiylik (daq)"><NumberInput value={form.duration_minutes} min={10} max={600} onChange={(n) => set('duration_minutes', n)} /></Field>
        </div>
        <Field label="Joy nomi"><input className={inputCls} value={form.location_name} maxLength={200} onChange={(e) => set('location_name', e.target.value)} placeholder="Eski shahar, Buxoro" /></Field>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Min kishi"><NumberInput value={form.min_team_size} min={2} max={6} onChange={(n) => set('min_team_size', n)} /></Field>
          <Field label="Optimal"><NumberInput value={form.optimal_team_size} min={2} max={6} onChange={(n) => set('optimal_team_size', n)} /></Field>
          <Field label="Max kishi"><NumberInput value={form.max_team_size} min={2} max={6} onChange={(n) => set('max_team_size', n)} /></Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="XP mukofot"><NumberInput value={form.xp_reward} min={0} max={10000} onChange={(n) => set('xp_reward', n)} /></Field>
          <Field label="Tekshiruv turi"><Select value={form.verification_type} onChange={(v) => set('verification_type', v as 'code' | 'manual')} options={[['code', 'Kod (avtomatik)'], ['manual', 'Admin tekshiradi']]} /></Field>
        </div>
        {form.verification_type === 'code' && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Javob kodi"><input className={inputCls} value={form.answer_code ?? ''} maxLength={200} onChange={(e) => set('answer_code', e.target.value)} placeholder="KALON" /></Field>
            <Field label="Urinishlar soni"><NumberInput value={form.max_attempts} min={1} max={20} onChange={(n) => set('max_attempts', n)} /></Field>
          </div>
        )}
        <Field label="Xavfsizlik qoidalari"><textarea className={`${inputCls} resize-none`} rows={3} value={form.safety_rules} maxLength={3000} onChange={(e) => set('safety_rules', e.target.value)} /></Field>
      </div>

      <SectionTitle>Rollar va clueʼlar ({form.clues.length})</SectionTitle>
      <p className="-mt-1 mb-3 text-xs leading-relaxed text-muted">Har bir clue bitta oʻyinchiga beriladi. Jamoa kichik boʻlsa, ayrimlar bir nechta clue oladi. Max jamoa hajmicha clue yozish tavsiya etiladi.</p>
      <div className="space-y-3">
        {form.clues.map((c, i) => (
          <Card key={c.id ?? `new-${i}`} className="p-4">
            <div className="flex gap-2">
              <input className={`${inputCls} py-2.5`} value={c.role} maxLength={50} placeholder="Rol nomi"
                onChange={(e) => set('clues', form.clues.map((x, j) => (j === i ? { ...x, role: e.target.value } : x)))} />
              <button type="button" disabled={form.clues.length <= 1}
                onClick={() => set('clues', form.clues.filter((_, j) => j !== i))}
                className="shrink-0 rounded-2xl border border-line px-3 text-danger disabled:opacity-30" aria-label="Oʻchirish">✕</button>
            </div>
            <textarea className={`${inputCls} mt-2 resize-none`} rows={3} value={c.content} maxLength={2000} placeholder="Maxfiy maʼlumot (faqat shu rol egasi koʻradi)"
              onChange={(e) => set('clues', form.clues.map((x, j) => (j === i ? { ...x, content: e.target.value } : x)))} />
          </Card>
        ))}
      </div>
      {form.clues.length < 12 && (
        <button type="button" onClick={() => set('clues', [...form.clues, { role: '', content: '' }])}
          className="mt-3 w-full rounded-2xl border border-dashed border-line py-3 text-sm text-accent">+ Clue qoʻshish</button>
      )}

      {msg && <p className={`mt-5 text-sm ${msg.includes('✓') || msg.includes('tuzildi') ? 'text-accent' : 'text-sage'}`}>{msg}</p>}
      <div className="mt-5 space-y-2">
        <Button onClick={() => { setMsg(null); save.mutate() }} loading={save.isPending}>Saqlash</Button>
        {!isNew && status !== 'published' && <Button variant="secondary" onClick={() => publish.mutate()} loading={publish.isPending}>Eʼlon qilish</Button>}
        {!isNew && status === 'published' && <Button variant="secondary" onClick={() => close.mutate()} loading={close.isPending}>Missiyani yopish</Button>}
      </div>

      {!isNew && (
        <>
          <SectionTitle>Navbat ({queue.data?.length ?? 0})</SectionTitle>
          <div className="space-y-2">
            {queue.data?.map((e) => (
              <div key={e.user_id} className="flex items-center justify-between rounded-2xl border border-line bg-surface px-4 py-3 text-sm">
                <span>{e.name}{e.username ? <span className="text-muted"> @{e.username}</span> : null}</span>
                <span className="text-xs text-muted">{e.preferred_team_size ? `${e.preferred_team_size} kishi · ` : ''}{new Date(e.joined_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
              </div>
            ))}
            {queue.data?.length === 0 && <p className="text-sm text-muted">Navbat boʻsh.</p>}
          </div>
          <div className="mt-3">
            <Button variant="secondary" onClick={() => matchNow.mutate()} loading={matchNow.isPending}
              disabled={(queue.data?.length ?? 0) < form.min_team_size}>⚡ Hozir jamoa tuzish</Button>
          </div>
          <SectionTitle>Jamoalar</SectionTitle>
          <TeamsList missionId={id} />
        </>
      )}
    </main>
  )
}
