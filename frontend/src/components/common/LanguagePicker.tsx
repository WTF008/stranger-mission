import { Segmented } from '../ui/Segmented'
import { LANGS, langName, type Lang } from '../../i18n'

export function LanguagePicker({ value, onChange }: { value: Lang; onChange: (l: Lang) => void }) {
  return <Segmented value={value} onChange={onChange} options={LANGS.map((l) => ({ value: l, label: langName(l) }))} />
}
