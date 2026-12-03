import { haptic } from '../../hooks/useTelegram'

interface Props<T extends string> {
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
}

/** Underlined tabs: quieter than a pill switch. */
export function Segmented<T extends string>({ value, options, onChange }: Props<T>) {
  return (
    <div className="grid border-b border-text/10" style={{ gridTemplateColumns: `repeat(${options.length}, 1fr)` }}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => {
            haptic('select')
            onChange(o.value)
          }}
          className={`-mb-px border-b px-2 py-3 text-[14px] transition ${
            value === o.value ? 'border-accent text-text' : 'border-transparent text-muted hover:text-text/80'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
