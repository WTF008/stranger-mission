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
    <main className="girih flex min-h-dvh flex-col items-center justify-center gap-6 px-8 text-center">
      <LogoMark size={72} />
      <Wordmark className="text-lg" />
      <div className="max-w-xs space-y-2">
        <h1 className="font-display text-xl">{t('tg.title')}</h1>
        <p className="text-sm leading-relaxed text-muted">{t('tg.text')}</p>
      </div>
      {bot && (
        <div className="w-full max-w-xs">
          <Button onClick={() => (window.location.href = `https://t.me/${bot}`)}>
            {t('tg.open')} · @{bot}
          </Button>
        </div>
      )}
    </main>
  )
}
