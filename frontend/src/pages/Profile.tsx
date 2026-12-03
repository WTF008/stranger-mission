import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Avatar } from '../components/ui/Avatar'
import { Button } from '../components/ui/Button'
import { SectionTitle } from '../components/ui/Card'
import { LanguagePicker } from '../components/common/LanguagePicker'
import { CityPicker, InterestPicker } from '../features/profile/Pickers'
import { canFullscreen, haptic, isDesktop, useFullscreen } from '../hooks/useTelegram'
import { Segmented } from '../components/ui/Segmented'
import { api } from '../services/api'
import { useAuth } from '../store/auth'
import { useT, type Lang } from '../i18n'

export function Profile() {
  const t = useT()
  const { user, setUser, setLang, lang } = useAuth()
  const u = user!
  const [city, setCity] = useState(u.city ?? 'bukhara')
  const [interests, setInterests] = useState<string[]>(u.interests)
  const [bio, setBio] = useState(u.bio ?? '')
  const [saved, setSaved] = useState(false)
  const [fullscreen, setFullscreen] = useFullscreen()
  const showScreen = isDesktop() && canFullscreen()


  const langMutation = useMutation({
    mutationFn: (language: Lang) => api.updateMe({ language }),
    onSuccess: setUser,
  })

  const save = useMutation({
    mutationFn: () => api.updateMe({ city, interests, bio }),
    onSuccess: (nu) => {
      haptic('success')
      setUser(nu)
      setSaved(true)
      setTimeout(() => setSaved(false), 1800)
    },
    onError: () => haptic('error'),
  })

  const changeLang = (l: Lang) => {
    setLang(l) // instant UI switch, then persist
    langMutation.mutate(l)
  }

  return (
    <main className="min-h-dvh px-5 pt-6 pb-28">
      <div className="rise flex items-center gap-4">
        <Avatar name={u.full_name || u.first_name} src={u.photo_url} size={64} />
        <div className="min-w-0">
          <p className="truncate font-display text-lg">{u.full_name || u.first_name}</p>
          {u.username && <p className="text-sm text-muted">@{u.username}</p>}
          {u.age_confirmed && (
            <span className="mt-1.5 inline-flex rounded-full bg-teal/10 px-2 py-0.5 text-[11px] font-semibold text-teal">
              ✓ {t('profile.age')}
            </span>
          )}
        </div>
      </div>

      <SectionTitle>{t('profile.language')}</SectionTitle>
      <LanguagePicker value={lang} onChange={changeLang} />

      {showScreen && (
        <>
          <SectionTitle>{t('profile.screen')}</SectionTitle>
          <Segmented
            value={fullscreen ? 'full' : 'window'}
            onChange={(v) => setFullscreen(v === 'full')}
            options={[
              { value: 'window', label: t('profile.window') },
              { value: 'full', label: t('profile.fullscreen') },
            ]}
          />
        </>
      )}

      <SectionTitle>{t('onb.profile.city')}</SectionTitle>
      <CityPicker value={city} onChange={setCity} />

      <SectionTitle>{t('onb.profile.interests')}</SectionTitle>
      <InterestPicker value={interests} onChange={setInterests} />

      <SectionTitle>{t('onb.profile.bio')}</SectionTitle>
      <textarea
        value={bio}
        onChange={(e) => setBio(e.target.value)}
        maxLength={300}
        rows={3}
        placeholder={t('onb.profile.bioPlaceholder')}
        className="w-full resize-none rounded-2xl border border-line bg-surface px-4 py-3 text-[15px] text-text placeholder:text-muted/50 focus:border-teal focus:outline-none"
      />

      {save.isError && <p className="mt-3 text-sm text-danger">{t('error.network')}</p>}
      <div className="mt-8 space-y-2">
        <Button onClick={() => save.mutate()} loading={save.isPending} disabled={interests.length === 0}>
          {saved ? `✓ ${t('common.saved')}` : t('common.save')}
        </Button>
      </div>
      <p className="mt-3 text-center text-xs text-muted/60">{t('profile.editHint')}</p>
    </main>
  )
}
