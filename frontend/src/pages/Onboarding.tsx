import { useCallback, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useNavigate } from 'react-router-dom'
import { Button } from '../components/ui/Button'
import { LogoMark } from '../components/ui/Logo'
import { ProgressDots } from '../components/ui/ProgressDots'
import { LanguagePicker } from '../components/common/LanguagePicker'
import { CityPicker, InterestPicker } from '../features/profile/Pickers'
import { MAX_INTERESTS } from '../features/profile/options'
import { haptic, useBackButton } from '../hooks/useTelegram'
import { api } from '../services/api'
import { useAuth } from '../store/auth'
import { useT, type Lang } from '../i18n'

const profileSchema = z.object({
  city: z.string({ error: 'onb.profile.cityRequired' }).min(1, 'onb.profile.cityRequired'),
  interests: z.array(z.string()).min(1, 'onb.profile.interestsRequired').max(MAX_INTERESTS, 'onb.profile.interestsMax'),
  bio: z.string().max(300).optional(),
})
type ProfileForm = z.infer<typeof profileSchema>

export function Onboarding() {
  const t = useT()
  const navigate = useNavigate()
  const { user, lang, setLang, setUser } = useAuth()
  const [step, setStep] = useState(user?.age_confirmed ? 2 : 0)
  const [adult, setAdult] = useState(user?.age_confirmed ?? false)
  const [showAdultError, setShowAdultError] = useState(false)

  const back = useCallback(() => setStep((s) => Math.max(0, s - 1)), [])
  useBackButton(step > 0 ? back : null)

  const form = useForm<ProfileForm>({
    resolver: zodResolver(profileSchema),
    defaultValues: { city: user?.city ?? 'bukhara', interests: user?.interests ?? [], bio: user?.bio ?? '' },
  })

  const save = useMutation({
    mutationFn: (v: ProfileForm) =>
      api.updateMe({ ...v, bio: v.bio ?? '', language: lang, age_confirmed: true }),
    onSuccess: (u) => {
      haptic('success')
      setUser(u)
      navigate('/', { replace: true })
    },
    onError: () => haptic('error'),
  })

  const changeLang = (l: Lang) => setLang(l)

  return (
    <main className="flex min-h-dvh flex-col px-6 pt-7 pb-safe">
      <header className="mb-8 flex items-center justify-between">
        <ProgressDots step={step} total={3} />
        <span className="text-[12px] text-muted">{t('onb.step', { n: step + 1 })}</span>
      </header>

      {step === 0 && (
        <section className="flex flex-1 flex-col">
          <div className="mb-8 mt-2">
            <LogoMark size={84} motion="draw" />
          </div>
          <h1 className="ink whitespace-pre-line font-display text-[46px] font-medium leading-[1.02]">
            {t('onb.welcome.title')}
          </h1>
          <p className="rise mt-5 max-w-[34ch] text-[15px] leading-relaxed text-muted">{t('onb.welcome.text')}</p>
          <ul className="rise mt-7 divide-y divide-text/10 border-y border-text/10">
            {(['onb.welcome.f1', 'onb.welcome.f2', 'onb.welcome.f3'] as const).map((k) => (
              <li key={k} className="flex items-center gap-3 py-3 text-[15px] text-text/90">
                <span className="h-1 w-1 shrink-0 rotate-45 bg-accent" />
                {t(k)}
              </li>
            ))}
          </ul>
          <div className="mt-8">
            <p className="mb-2 text-[13px] font-medium text-muted">{t('onb.welcome.lang')}</p>
            <LanguagePicker value={lang} onChange={changeLang} />
          </div>
          <div className="mt-auto pt-8">
            <Button onClick={() => setStep(1)}>{t('onb.welcome.cta')}</Button>
          </div>
        </section>
      )}

      {step === 1 && (
        <section className="flex flex-1 flex-col">
          <p className="font-display text-[56px] font-medium leading-none text-accent">18+</p>
          <h1 className="mt-4 font-display text-[34px] font-medium leading-tight">{t('onb.safety.title')}</h1>
          <p className="mt-2 text-[15px] text-muted">{t('onb.safety.text')}</p>
          <ul className="mt-6 divide-y divide-text/10 border-y border-text/10">
            {(['onb.safety.r1', 'onb.safety.r2', 'onb.safety.r3', 'onb.safety.r4'] as const).map((k) => (
              <li key={k} className="flex gap-3 py-3 text-[14px] leading-snug text-text/90">
                <span className="mt-[7px] h-1 w-1 shrink-0 rotate-45 bg-accent" />
                {t(k)}
              </li>
            ))}
          </ul>
          <label
            className={`mt-6 flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-4 transition ${
              adult ? 'border-accent/60 bg-accent/5' : showAdultError ? 'border-danger/70' : 'border-text/15'
            }`}
          >
            <input
              type="checkbox"
              checked={adult}
              onChange={(e) => {
                haptic('select')
                setAdult(e.target.checked)
                setShowAdultError(false)
              }}
              className="mt-0.5 h-5 w-5 shrink-0 accent-accent"
            />
            <span className="text-[15px] font-medium leading-snug">{t('onb.safety.confirm')}</span>
          </label>
          {showAdultError && <p className="mt-2 text-sm text-danger">{t('onb.safety.required')}</p>}
          <div className="mt-auto pt-8">
            <Button
              onClick={() => {
                if (!adult) {
                  haptic('error')
                  setShowAdultError(true)
                  return
                }
                setStep(2)
              }}
            >
              {t('common.continue')}
            </Button>
          </div>
        </section>
      )}

      {step === 2 && (
        <form className="flex flex-1 flex-col" onSubmit={form.handleSubmit((v) => save.mutate(v))}>
          <h1 className="font-display text-[34px] font-medium leading-tight">{t('onb.profile.title')}</h1>

          <div className="rise mt-6">
            <p className="mb-2.5 text-[13px] font-medium text-muted">{t('onb.profile.city')}</p>
            <Controller
              control={form.control}
              name="city"
              render={({ field }) => <CityPicker value={field.value} onChange={field.onChange} />}
            />
            {form.formState.errors.city && (
              <p className="mt-2 text-sm text-danger">{t(form.formState.errors.city.message as never)}</p>
            )}
          </div>

          <div className="rise mt-7">
            <div className="mb-2.5 flex items-baseline justify-between">
              <p className="text-[13px] font-medium text-muted">{t('onb.profile.interests')}</p>
              <p className="text-xs text-muted/70">
                {form.watch('interests').length}/{MAX_INTERESTS} · {t('onb.profile.interestsHint')}
              </p>
            </div>
            <Controller
              control={form.control}
              name="interests"
              render={({ field }) => <InterestPicker value={field.value} onChange={field.onChange} />}
            />
            {form.formState.errors.interests && (
              <p className="mt-2 text-sm text-danger">{t(form.formState.errors.interests.message as never)}</p>
            )}
          </div>

          <div className="rise mt-7">
            <p className="mb-2.5 text-[13px] font-medium text-muted">
              {t('onb.profile.bio')} <span className="text-muted/60">· {t('common.optional')}</span>
            </p>
            <textarea
              {...form.register('bio')}
              maxLength={300}
              rows={3}
              placeholder={t('onb.profile.bioPlaceholder')}
              className="w-full resize-none rounded-xl border border-text/15 bg-transparent px-4 py-3 text-[15px] text-text placeholder:text-muted/50 focus:border-accent/70 focus:outline-none"
            />
          </div>

          {save.isError && <p className="mt-3 text-sm text-danger">{t('error.network')}</p>}
          <div className="mt-auto pt-8">
            <Button type="submit" loading={save.isPending}>
              {t('onb.profile.cta')}
            </Button>
          </div>
        </form>
      )}
    </main>
  )
}
