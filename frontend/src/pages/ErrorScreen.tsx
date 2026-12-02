import { LogoMark } from '../components/ui/Logo'
import { Button } from '../components/ui/Button'
import { useT } from '../i18n'

export function ErrorScreen({ code, onRetry }: { code: string; onRetry: () => void }) {
  const t = useT()
  const text =
    code === 'INIT_DATA_EXPIRED' ? t('error.expired') : code === 'NETWORK' ? t('error.network') : code === 'USER_BLOCKED' ? t('error.blocked') : t('error.generic')
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-5 px-8 text-center">
      <LogoMark size={64} />
      <h1 className="font-display text-lg">{t('error.title')}</h1>
      <p className="max-w-xs text-sm leading-relaxed text-muted">{text}</p>
      <p className="font-mono text-[11px] text-muted/60">{code}</p>
      <div className="w-full max-w-xs">
        <Button variant="secondary" onClick={onRetry}>
          {t('common.retry')}
        </Button>
      </div>
    </main>
  )
}
