import { useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { api, BASE } from '../services/api'
import { getTelegram } from './useTelegram'
import { useAuth } from '../store/auth'

/**
 * One socket while the Mini App is on screen. The server uses it to tell a real exit
 * (closed, hidden, phone locked) from a player who is still here; leaving for longer than
 * the grace period before the mission starts costs a strike. "away"/"back" are sent on
 * visibility changes and Telegram's activated/deactivated events.
 */
export function usePresence() {
  const qc = useQueryClient()
  const setUser = useAuth((s) => s.setUser)

  useEffect(() => {
    let ws: WebSocket | null = null
    let ping: ReturnType<typeof setInterval> | undefined
    let retry: ReturnType<typeof setTimeout> | undefined
    let attempts = 0
    let closed = false
    let away = document.visibilityState === 'hidden'

    const send = (type: string) => ws?.readyState === WebSocket.OPEN && ws.send(JSON.stringify({ type }))

    const refresh = () => {
      api.me().then(setUser).catch(() => undefined)
      qc.invalidateQueries({ queryKey: ['playState'] })
      qc.invalidateQueries({ queryKey: ['team'] })
    }

    const connect = () => {
      clearTimeout(retry)
      const token = useAuth.getState().accessToken
      if (!token || closed) return
      ws = new WebSocket(`${BASE.replace(/^http/, 'ws')}/ws/v1/presence?token=${encodeURIComponent(token)}`)
      ws.onopen = () => {
        attempts = 0
        if (away) send('away')
        ping = setInterval(() => send('ping'), 25_000)
      }
      ws.onclose = (e) => {
        clearInterval(ping)
        ws = null
        if (closed) return
        attempts += 1
        if (e.code === 4401) {
          // expired access token: any API call renews it, then reconnect
          api.me().then(setUser).catch(() => undefined).finally(() => { retry = setTimeout(connect, 500) })
          return
        }
        if (e.code === 4403) return // blocked: the session handler shows the right screen
        retry = setTimeout(connect, Math.min(10_000, 500 * 2 ** attempts))
      }
    }

    const goAway = () => {
      if (away) return
      away = true
      send('away')
    }
    const comeBack = () => {
      if (!away) return
      away = false
      if (ws?.readyState === WebSocket.OPEN) send('back')
      else {
        attempts = 0
        connect() // iOS may have killed the socket in the background
      }
      refresh()
    }
    const onVisibility = () => (document.visibilityState === 'hidden' ? goAway() : comeBack())

    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', goAway)
    const tg = getTelegram() as unknown as { onEvent?: (e: string, cb: () => void) => void; offEvent?: (e: string, cb: () => void) => void } | null
    tg?.onEvent?.('deactivated', goAway)
    tg?.onEvent?.('activated', comeBack)
    connect()

    return () => {
      closed = true
      clearInterval(ping)
      clearTimeout(retry)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', goAway)
      tg?.offEvent?.('deactivated', goAway)
      tg?.offEvent?.('activated', comeBack)
      ws?.close()
    }
  }, [qc, setUser])
}

export function PresenceSocket() {
  usePresence()
  return null
}
