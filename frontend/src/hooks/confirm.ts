import { getTelegram } from './useTelegram'

/** Native Telegram confirm when available (browser dialogs block the webview). */
export function confirmAction(message: string): Promise<boolean> {
  const tg = getTelegram()
  if (tg?.showConfirm) {
    return new Promise((resolve) => {
      try {
        tg.showConfirm(message, (ok) => resolve(Boolean(ok)))
      } catch {
        resolve(window.confirm(message))
      }
    })
  }
  return Promise.resolve(window.confirm(message))
}
