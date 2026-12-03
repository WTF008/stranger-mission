export function ProgressDots({ step, total }: { step: number; total: number }) {
  return (
    <div className="flex gap-1.5" aria-hidden>
      {Array.from({ length: total }).map((_, i) => (
        <span key={i} className={`h-px w-8 transition-colors duration-500 ${i <= step ? 'bg-accent' : 'bg-text/15'}`} />
      ))}
    </div>
  )
}
