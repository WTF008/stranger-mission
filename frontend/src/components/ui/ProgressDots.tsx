export function ProgressDots({ step, total }: { step: number; total: number }) {
  return (
    <div className="flex gap-1.5" aria-hidden>
      {Array.from({ length: total }).map((_, i) => (
        <span
          key={i}
          className={`h-1.5 rounded-full transition-all duration-300 ${i === step ? 'w-7 bg-teal' : i < step ? 'w-3 bg-teal/50' : 'w-3 bg-line'}`}
        />
      ))}
    </div>
  )
}
