import { LogoMark } from '../components/ui/Logo'
import { Button } from '../components/ui/Button'
import { useT } from '../i18n'

export function ErrorScreen({ code, onRetry }: { code: string; onRetry: () => void }) {
  const t = useT()
  const blocked = code === 'USER_BLOCKED' || code === 'USER_AUTO_BLOCKED'
  const text =
    code === 'INIT_DATA_EXPIRED' ? t('error.expired') : code === 'NETWORK' ? t('error.network') : code === 'USER_BLOCKED' ? t('error.blocked') : code === 'USER_AUTO_BLOCKED' ? t('error.autoBlocked') : t('error.generic')
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 px-8 text-center">
      <LogoMark size={64} />
      <h1 className="font-display text-[28px] font-medium">{blocked ? t('error.blockedTitle') : t('error.title')}</h1>
      <p className="max-w-xs text-[14px] leading-relaxed text-muted">{text}</p>
      {!blocked && <p className="text-[11px] text-muted/50">{code}</p>}
      {!blocked && (
        <div className="w-full max-w-xs">
          <Button variant="secondary" onClick={onRetry}>{t('common.retry')}</Button>
        </div>
      )}
    </main>
  )
}
