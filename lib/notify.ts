import { dueNotifications } from "./cycle"
import type { Reminder, TrackerState } from "./types"

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? ""

export async function ensureNotificationPermission(): Promise<NotificationPermission> {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "denied"
  }
  if (Notification.permission === "granted" || Notification.permission === "denied") {
    return Notification.permission
  }
  return Notification.requestPermission()
}

export function showReminder(reminder: Reminder): void {
  if (typeof window === "undefined" || !("Notification" in window)) return
  if (Notification.permission !== "granted") return
  const notification = new Notification(reminder.title, {
    body: reminder.body,
    tag: reminder.id,
    icon: `${basePath}/icon.svg`,
  })
  notification.onclick = () => {
    window.focus()
    notification.close()
  }
}

export function collectDue(
  state: TrackerState,
  today: string,
  hour: number,
): Reminder[] {
  return dueNotifications(state, today, hour)
}
