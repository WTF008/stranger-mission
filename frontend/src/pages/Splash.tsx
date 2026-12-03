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
    <main className="flex min-h-dvh flex-col items-center justify-center gap-7 px-8 text-center">
      <LogoMark size={96} motion="loop" />
      <Wordmark className="text-[15px]" />
      <p className="max-w-[17rem] font-display text-[17px] italic leading-snug text-muted">{slow ? t('splash.waking') : t('splash.loading')}</p>
    </main>
  )
}
