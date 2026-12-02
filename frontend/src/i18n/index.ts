import { useCallback } from 'react'
import { useAuth } from '../store/auth'
import en from './en'
import ru from './ru'
import uz, { type Dict } from './uz'

export type Lang = 'uz' | 'ru' | 'en'
export const LANGS: Lang[] = ['uz', 'ru', 'en']
const DICTS: Record<Lang, Dict> = { uz, ru, en }

export type TKey = keyof Dict

export function translate(lang: Lang, key: TKey, vars?: Record<string, string | number>): string {
  let s = DICTS[lang]?.[key] ?? uz[key] ?? key
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v))
  return s
}

export function detectLang(code?: string | null): Lang {
  const c = (code ?? '').slice(0, 2).toLowerCase()
  return (LANGS as string[]).includes(c) ? (c as Lang) : 'uz'
}

export function useT() {
  const lang = useAuth((s) => s.lang)
  return useCallback((key: TKey, vars?: Record<string, string | number>) => translate(lang, key, vars), [lang])
}

export function langName(lang: Lang) {
  return DICTS[lang]['lang.name']
}
