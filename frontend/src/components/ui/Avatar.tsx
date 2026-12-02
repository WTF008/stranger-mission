export function Avatar({ name, src, size = 48 }: { name: string; src?: string | null; size?: number }) {
  const initials = name
    .split(' ')
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase()
  return src ? (
    <img src={src} alt="" width={size} height={size} className="rounded-2xl object-cover ring-1 ring-line" style={{ width: size, height: size }} />
  ) : (
    <div
      className="flex items-center justify-center rounded-2xl bg-gradient-to-br from-teal-deep to-surface-2 font-display text-text ring-1 ring-line"
      style={{ width: size, height: size, fontSize: size * 0.36 }}
    >
      {initials || '?'}
    </div>
  )
}
