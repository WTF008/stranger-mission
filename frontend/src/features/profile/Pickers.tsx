import { Chip } from '../../components/ui/Chip'
import { useT } from '../../i18n'
import { CITIES, INTERESTS, MAX_INTERESTS, PILOT_CITY, cityKey, interestKey } from './options'

export function CityPicker({ value, onChange }: { value: string | null; onChange: (c: string) => void }) {
  const t = useT()
  return (
    <div className="flex flex-wrap gap-2">
      {CITIES.map((c) => (
        <Chip key={c} selected={value === c} onClick={() => onChange(c)} badge={c === PILOT_CITY ? t('onb.profile.pilot') : undefined}>
          {t(cityKey(c))}
        </Chip>
      ))}
    </div>
  )
}

export function InterestPicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const t = useT()
  const toggle = (id: string) => {
    if (value.includes(id)) onChange(value.filter((x) => x !== id))
    else if (value.length < MAX_INTERESTS) onChange([...value, id])
  }
  return (
    <div className="flex flex-wrap gap-2">
      {INTERESTS.map((i) => (
        <Chip key={i.id} selected={value.includes(i.id)} onClick={() => toggle(i.id)}>
          <span aria-hidden>{i.emoji}</span>
          {t(interestKey(i.id))}
        </Chip>
      ))}
    </div>
  )
}
