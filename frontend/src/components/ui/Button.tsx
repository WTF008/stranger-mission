import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { haptic } from '../../hooks/useTelegram'

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost'
  loading?: boolean
  children: ReactNode
}

export function Button({ variant = 'primary', loading, disabled, className = '', children, onClick, ...rest }: Props) {
  const base =
    'relative inline-flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-4 text-[15px] font-semibold transition active:scale-[0.98] disabled:opacity-40 disabled:active:scale-100'
  const styles = {
    primary: 'bg-teal text-ink shadow-[0_8px_30px_-8px_rgba(45,212,191,0.55)]',
    secondary: 'bg-surface-2 text-text border border-line',
    ghost: 'bg-transparent text-muted',
  }[variant]
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      onClick={(e) => {
        haptic('light')
        onClick?.(e)
      }}
      className={`${base} ${styles} ${className}`}
    >
      {loading && <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />}
      {children}
    </button>
  )
}
