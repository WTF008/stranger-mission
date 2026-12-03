import { useQuery } from '@tanstack/react-query'
import { LogoMark, Wordmark } from '../components/ui/Logo'
import { Button } from '../components/ui/Button'
import { api } from '../services/api'
import { useT } from '../i18n'

export function OpenInTelegram() {
  const t = useT()
  const meta = useQuery({ queryKey: ['meta'], queryFn: api.meta, retry: 1 })
  const bot = meta.data?.bot_username
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-7 px-8 text-center">
      <LogoMark size={88} motion="draw" />
      <Wordmark className="text-[14px]" />
      <div className="max-w-xs space-y-3">
        <h1 className="font-display text-[30px] font-medium leading-tight">{t('tg.title')}</h1>
        <p className="text-[14px] leading-relaxed text-muted">{t('tg.text')}</p>
      </div>
      {bot && (
        <div className="w-full max-w-xs">
          <Button onClick={() => (window.location.href = `https://t.me/${bot}`)}>{t('tg.open')}</Button>
          <p className="mt-3 text-[13px] text-muted">@{bot}</p>
        </div>
      )}
    </main>
  )
}
