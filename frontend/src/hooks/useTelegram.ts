import type { WebApp } from 'telegram-web-app'
import { useCallback, useEffect, useState } from 'react'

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

const DESKTOP_PLATFORMS = ['tdesktop', 'macos', 'weba', 'webk', 'web', 'unigram']
const FULLSCREEN_PREF = 'sm_fullscreen'

/** Telegram Desktop / macOS / Web: the Mini App opens in a small window there. */
export function isDesktop(): boolean {
  return DESKTOP_PLATFORMS.includes(getTelegram()?.platform ?? '')
}

export function canFullscreen(): boolean {
  const tg = getTelegram()
  return Boolean(tg?.isVersionAtLeast?.('8.0') && typeof tg.requestFullscreen === 'function')
}

function fullscreenPreferred(): boolean {
  try {
    return localStorage.getItem(FULLSCREEN_PREF) !== '0'
  } catch {
    return true
  }
}

export function setFullscreen(on: boolean) {
  const tg = getTelegram()
  if (!tg || !canFullscreen()) return
  try {
    localStorage.setItem(FULLSCREEN_PREF, on ? '1' : '0')
  } catch {
    /* storage may be unavailable */
  }
  try {
    if (on && !tg.isFullscreen) tg.requestFullscreen()
    if (!on && tg.isFullscreen) tg.exitFullscreen()
  } catch {
    /* not supported on this client */
  }
}

/** Current full-screen state, updated by Telegram events. */
export function useFullscreen(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(() => Boolean(getTelegram()?.isFullscreen))
  useEffect(() => {
    const tg = getTelegram()
    if (!tg || !canFullscreen()) return
    const sync = () => setOn(Boolean(tg.isFullscreen))
    tg.onEvent('fullscreenChanged', sync)
    tg.onEvent('fullscreenFailed', sync)
    return () => {
      tg.offEvent('fullscreenChanged', sync)
      tg.offEvent('fullscreenFailed', sync)
    }
  }, [])
  return [on, useCallback((v: boolean) => setFullscreen(v), [])]
}

export function useMediaQuery(query: string): boolean {
  const [match, setMatch] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const mq = window.matchMedia(query)
    const on = () => setMatch(mq.matches)
    mq.addEventListener('change', on)
    on()
    return () => mq.removeEventListener('change', on)
  }, [query])
  return match
}

export function useTelegramSetup() {
  useEffect(() => {
    const tg = getTelegram()
    if (!tg) return
    tg.ready()
    tg.expand()
    // On desktop the default Mini App window is narrow: open full screen unless the user turned it off.
    if (isDesktop() && canFullscreen() && fullscreenPreferred()) setFullscreen(true)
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
