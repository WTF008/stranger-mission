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
      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-2 text-sm transition active:scale-95 ${
        selected
          ? 'border-teal bg-teal/15 text-teal'
          : 'border-line bg-surface text-text hover:border-muted/40'
      }`}
    >
      {children}
      {badge && (
        <span className="rounded-full bg-gold/20 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-gold">
          {badge}
        </span>
      )}
    </button>
  )
}
