import { haptic } from '../../hooks/useTelegram'

interface Props<T extends string> {
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
}

export function Segmented<T extends string>({ value, options, onChange }: Props<T>) {
  return (
    <div className="grid rounded-2xl border border-line bg-surface p-1" style={{ gridTemplateColumns: `repeat(${options.length}, 1fr)` }}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => {
            haptic('select')
            onChange(o.value)
          }}
          className={`rounded-xl px-2 py-2.5 text-sm font-medium transition ${
            value === o.value ? 'bg-surface-2 text-text shadow-sm ring-1 ring-line' : 'text-muted'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
