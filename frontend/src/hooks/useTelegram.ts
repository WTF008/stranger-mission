import type { WebApp } from 'telegram-web-app'
import { useEffect } from 'react'

export const BRAND_BG = '#0A0E17'

export function getTelegram(): WebApp | undefined {
  return window.Telegram?.WebApp
}

/** initData is only present when the page is opened inside Telegram. */
export function getInitData(): string {
  return getTelegram()?.initData ?? ''
}

export function haptic(kind: 'light' | 'medium' | 'select' | 'success' | 'error' = 'light') {
  const h = getTelegram()?.HapticFeedback
  if (!h) return
  try {
    if (kind === 'select') h.selectionChanged()
    else if (kind === 'success' || kind === 'error') h.notificationOccurred(kind)
    else h.impactOccurred(kind)
  } catch {
    /* older clients */
  }
}

export function useTelegramSetup() {
  useEffect(() => {
    const tg = getTelegram()
    if (!tg) return
    tg.ready()
    tg.expand()
    try {
      tg.setHeaderColor(BRAND_BG)
      tg.setBackgroundColor(BRAND_BG)
      tg.setBottomBarColor?.(BRAND_BG)
      tg.disableVerticalSwipes?.()
    } catch {
      /* methods differ between client versions */
    }
  }, [])
}

/** Shows Telegram's native back button while the component is mounted. */
export function useBackButton(onBack: (() => void) | null) {
  useEffect(() => {
    const bb = getTelegram()?.BackButton
    if (!bb || !onBack) return
    bb.onClick(onBack)
    bb.show()
    return () => {
      bb.offClick(onBack)
      bb.hide()
    }
  }, [onBack])
}
