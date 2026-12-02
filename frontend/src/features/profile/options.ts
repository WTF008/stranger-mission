import type { TKey } from '../../i18n'

export const CITIES = ['bukhara', 'tashkent', 'samarkand', 'navoi', 'khiva', 'other'] as const
export const PILOT_CITY = 'bukhara'

export const INTERESTS: { id: string; emoji: string }[] = [
  { id: 'adventure', emoji: '🧭' },
  { id: 'mystery', emoji: '🕵️' },
  { id: 'history', emoji: '🏛️' },
  { id: 'creative', emoji: '🎨' },
  { id: 'photography', emoji: '📷' },
  { id: 'social', emoji: '🤝' },
  { id: 'knowledge', emoji: '🧠' },
  { id: 'technology', emoji: '💻' },
  { id: 'games', emoji: '🎲' },
  { id: 'sport', emoji: '⚽' },
  { id: 'music', emoji: '🎵' },
  { id: 'art', emoji: '🖌️' },
  { id: 'travel', emoji: '✈️' },
  { id: 'business', emoji: '💼' },
]
export const MAX_INTERESTS = 5

export const cityKey = (c: string) => `city.${c}` as TKey
export const interestKey = (i: string) => `interest.${i}` as TKey
export const interestEmoji = (i: string) => INTERESTS.find((x) => x.id === i)?.emoji ?? '•'
