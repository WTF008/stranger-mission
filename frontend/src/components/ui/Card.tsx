import type { ReactNode } from 'react'

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-text/10 bg-surface/70 p-5 ${className}`}>{children}</div>
}

/** Quiet serif section heading, sentence case. */
export function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="mb-3 mt-9 font-display text-[22px] font-medium leading-tight text-text">{children}</h2>
}
