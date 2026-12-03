import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { haptic } from '../../hooks/useTelegram'

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost'
  loading?: boolean
  children: ReactNode
}

export function Button({ variant = 'primary', loading, disabled, className = '', children, onClick, ...rest }: Props) {
  const base =
    'relative inline-flex w-full items-center justify-center gap-2 rounded-xl px-5 py-[15px] text-[15px] font-medium tracking-[0.01em] transition active:scale-[0.985] disabled:opacity-35 disabled:active:scale-100'
  const styles = {
    primary: 'bg-accent text-ink shadow-[0_10px_40px_-12px_rgba(224,176,98,0.55)]',
    secondary: 'border border-text/20 text-text hover:border-text/35',
    ghost: 'text-muted',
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
      {loading && <span className="h-4 w-4 animate-spin rounded-full border-[1.5px] border-current border-t-transparent" />}
      {children}
    </button>
  )
}
