export function Avatar({ name, src, size = 48 }: { name: string; src?: string | null; size?: number }) {
  const initials = name
    .split(' ')
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase()
  return src ? (
    <img src={src} alt="" width={size} height={size} className="rounded-full object-cover ring-1 ring-text/15" style={{ width: size, height: size }} />
  ) : (
    <div
      className="flex items-center justify-center rounded-full bg-surface-2 font-display text-text/90 ring-1 ring-text/15"
      style={{ width: size, height: size, fontSize: size * 0.42 }}
    >
      {initials || '?'}
    </div>
  )
}
