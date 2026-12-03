interface Props {
  size?: number
  /** 'draw' plays once, 'loop' keeps assembling (waiting screens), 'static' is still */
  motion?: 'static' | 'draw' | 'loop'
  /** kept for older call sites: a slowly assembling star */
  spinning?: boolean
  missing?: boolean
}

const SQ = 4 * 28 // perimeter of a 28px square, for the stroke-draw animation

/** Brand mark: an 8-point Bukhara star whose two halves are held by different people. */
export function LogoMark({ size = 56, motion = 'static', spinning = false, missing = true }: Props) {
  const mode = spinning ? 'loop' : motion
  const cls = mode === 'draw' ? 'star-draw' : mode === 'loop' ? 'star-loop' : ''
  return (
    <svg width={size} height={size} viewBox="-32 -32 64 64" aria-hidden className={cls}>
      <g fill="none" strokeWidth="1.6" strokeLinejoin="round" style={{ ['--len' as string]: SQ }}>
        <rect x="-14" y="-14" width="28" height="28" stroke="#E0B062" />
        <rect className="late" x="-14" y="-14" width="28" height="28" stroke="#ECE4D2" strokeOpacity="0.5" transform="rotate(45)" />
      </g>
      {missing && <path d="M14 -14 L22 -22" stroke="#E0B062" strokeWidth="1.6" strokeLinecap="round" style={{ ['--len' as string]: 12 }} />}
      <circle r="2.6" fill="#E0B062" className={mode === 'loop' ? 'breathe' : ''} />
    </svg>
  )
}

export function Wordmark({ className = '' }: { className?: string }) {
  return (
    <div className={`font-display font-medium leading-none tracking-[0.18em] text-text ${className}`}>
      STRANGER MISSION
    </div>
  )
}

/** The star with the level number, set in the serif. */
export function LevelBadge({ level, size = 64 }: { level: number; size?: number }) {
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox="-32 -32 64 64" aria-hidden>
        <g fill="none" strokeWidth="1.4" strokeLinejoin="round">
          <rect x="-19" y="-19" width="38" height="38" stroke="#E0B062" strokeOpacity="0.85" />
          <rect x="-19" y="-19" width="38" height="38" stroke="#ECE4D2" strokeOpacity="0.35" transform="rotate(45)" />
        </g>
      </svg>
      <span className="absolute inset-0 flex items-center justify-center font-display text-[26px] font-medium text-text">{level}</span>
    </div>
  )
}
