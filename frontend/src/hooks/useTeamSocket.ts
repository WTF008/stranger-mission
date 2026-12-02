import { useEffect, useRef, useState } from 'react'
import { BASE } from '../services/api'
import { useAuth } from '../store/auth'
import type { ChatMessage } from '../types'

type Event = { type: string; message?: ChatMessage; [k: string]: unknown }

/** Team Room WebSocket with ping + automatic reconnect. */
export function useTeamSocket(teamId: string | undefined, onEvent: (e: Event) => void) {
  const [online, setOnline] = useState(true)
  const handler = useRef(onEvent)
  handler.current = onEvent

  useEffect(() => {
    if (!teamId) return
    let ws: WebSocket | null = null
    let ping: ReturnType<typeof setInterval> | undefined
    let retry: ReturnType<typeof setTimeout> | undefined
    let attempts = 0
    let closed = false

    const connect = () => {
      const token = useAuth.getState().accessToken
      if (!token) return
      ws = new WebSocket(`${BASE.replace(/^http/, 'ws')}/ws/v1/teams/${teamId}?token=${encodeURIComponent(token)}`)
      ws.onopen = () => {
        attempts = 0
        setOnline(true)
        ping = setInterval(() => ws?.readyState === WebSocket.OPEN && ws.send(JSON.stringify({ type: 'ping' })), 25_000)
      }
      ws.onmessage = (m) => {
        try {
          handler.current(JSON.parse(m.data))
        } catch {
          /* ignore malformed frames */
        }
      }
      ws.onclose = () => {
        clearInterval(ping)
        if (closed) return
        setOnline(false)
        attempts += 1
        retry = setTimeout(connect, Math.min(15_000, 1000 * 2 ** attempts))
      }
    }
    connect()
    return () => {
      closed = true
      clearInterval(ping)
      clearTimeout(retry)
      ws?.close()
    }
  }, [teamId])

  return { online }
}
