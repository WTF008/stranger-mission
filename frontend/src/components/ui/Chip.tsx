import type { ReactNode } from 'react'
import { haptic } from '../../hooks/useTelegram'

interface Props {
  selected?: boolean
  onClick?: () => void
  children: ReactNode
  badge?: string
}

export function Chip({ selected, onClick, children, badge }: Props) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={() => {
        haptic('select')
        onClick?.()
      }}
      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-[7px] text-[14px] transition active:scale-95 ${
        selected ? 'border-accent/70 bg-accent/10 text-accent' : 'border-text/15 text-text/85 hover:border-text/30'
      }`}
    >
      {children}
      {badge && <span className="text-[11px] italic text-accent/80">{badge}</span>}
    </button>
  )
}
