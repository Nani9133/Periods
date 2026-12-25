const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

export function isISODate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false
  const date = parseISODate(value)
  return toISODate(date) === value
}

export function toISODate(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

export function parseISODate(iso: string): Date {
  const [year, month, day] = iso.split("-").map(Number)
  return new Date(year, month - 1, day)
}

export function addDays(iso: string, days: number): string {
  const date = parseISODate(iso)
  date.setDate(date.getDate() + days)
  return toISODate(date)
}

export function diffDays(from: string, to: string): number {
  const start = parseISODate(from)
  const end = parseISODate(to)
  return Math.round((end.getTime() - start.getTime()) / 86_400_000)
}

export function todayISO(now = new Date()): string {
  return toISODate(now)
}

export function compareISO(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function formatLong(iso: string): string {
  return parseISODate(iso).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  })
}

export function formatShort(iso: string): string {
  return parseISODate(iso).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  })
}

export function monthLabel(year: number, monthIndex: number): string {
  return new Date(year, monthIndex, 1).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  })
}

export function startOfMonth(year: number, monthIndex: number): string {
  return toISODate(new Date(year, monthIndex, 1))
}

export function daysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate()
}

/** Monday-first weekday index: 0 = Monday, 6 = Sunday. */
export function mondayIndex(iso: string): number {
  const day = parseISODate(iso).getDay()
  return day === 0 ? 6 : day - 1
}
