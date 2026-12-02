interface Props {
  size?: number
  spinning?: boolean
  missing?: boolean
}

/** Brand mark: an 8-point Bukhara star with one piece set apart — "find your team". */
export function LogoMark({ size = 56, spinning = false, missing = true }: Props) {
  return (
    <svg width={size} height={size} viewBox="-32 -32 64 64" aria-hidden className={spinning ? 'spin-slow' : ''}>
      <g fill="none" strokeWidth="3.2" strokeLinejoin="round">
        <rect x="-16" y="-16" width="32" height="32" stroke="#2DD4BF" />
        <rect x="-16" y="-16" width="32" height="32" stroke="#2DD4BF" transform="rotate(45)" opacity="0.55" />
      </g>
      {missing && <path d="M16 -16 L26 -26" stroke="#F5B942" strokeWidth="3.2" strokeLinecap="round" />}
      <circle r="5" fill="#F5B942" />
    </svg>
  )
}

export function Wordmark({ className = '' }: { className?: string }) {
  return (
    <div className={`font-display leading-none tracking-tight ${className}`}>
      <span className="text-text">STRANGER</span> <span className="text-teal">MISSION</span>
    </div>
  )
}

/** 8-point star badge with the level number. */
export function LevelBadge({ level, size = 64 }: { level: number; size?: number }) {
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox="-32 -32 64 64" aria-hidden>
        <g fill="rgba(45,212,191,0.10)" stroke="#2DD4BF" strokeWidth="2.4" strokeLinejoin="round">
          <rect x="-19" y="-19" width="38" height="38" />
          <rect x="-19" y="-19" width="38" height="38" transform="rotate(45)" />
        </g>
      </svg>
      <span className="absolute inset-0 flex items-center justify-center font-display text-xl text-text">{level}</span>
    </div>
  )
}
