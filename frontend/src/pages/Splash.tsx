import { useEffect, useState } from 'react'
import { LogoMark, Wordmark } from '../components/ui/Logo'
import { useT } from '../i18n'

export function Splash() {
  const t = useT()
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const id = setTimeout(() => setSlow(true), 4000)
    return () => clearTimeout(id)
  }, [])
  return (
    <main className="girih flex min-h-dvh flex-col items-center justify-center gap-6 px-8 text-center">
      <LogoMark size={88} spinning />
      <Wordmark className="text-xl" />
      <p className="text-sm text-muted">{slow ? t('splash.waking') : t('splash.loading')}</p>
    </main>
  )
}
