import { emptyState } from "./cycle"
import { isISODate } from "./dates"
import type { TrackerState } from "./types"

const LEGACY_KEY = "luna-cycle-v1"
const MIGRATED_KEY = "periods-legacy-migrated"

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

export function storageKey(userId: string): string {
  return `periods-cycle-v1:${userId}`
}

export function normalizeState(raw: unknown): TrackerState {
  const base = emptyState()
  if (!isRecord(raw)) return base

  const periodStarts = Array.isArray(raw.periodStarts)
    ? raw.periodStarts.filter((item): item is string => typeof item === "string" && isISODate(item))
    : []

  const periodEnds: Record<string, string> = {}
  if (isRecord(raw.periodEnds)) {
    for (const [start, end] of Object.entries(raw.periodEnds)) {
      if (isISODate(start) && typeof end === "string" && isISODate(end)) {
        periodEnds[start] = end
      }
    }
  }

  const logs: TrackerState["logs"] = {}
  if (isRecord(raw.logs)) {
    for (const [date, value] of Object.entries(raw.logs)) {
      if (!isISODate(date) || !isRecord(value)) continue
      logs[date] = {
        date,
        flow:
          value.flow === "spotting" ||
          value.flow === "light" ||
          value.flow === "medium" ||
          value.flow === "heavy"
            ? value.flow
            : undefined,
        symptoms: Array.isArray(value.symptoms)
          ? value.symptoms.filter((item): item is string => typeof item === "string")
          : [],
        note: typeof value.note === "string" ? value.note : "",
      }
    }
  }

  const alertsRaw = isRecord(raw.alerts) ? raw.alerts : {}
  const notified: Record<string, string> = {}
  if (isRecord(raw.notified)) {
    for (const [id, date] of Object.entries(raw.notified)) {
      if (typeof date === "string" && isISODate(date)) notified[id] = date
    }
  }

  return {
    version: 1,
    setupComplete: raw.setupComplete === true,
    displayName: typeof raw.displayName === "string" ? raw.displayName.slice(0, 40) : "",
    typicalCycleLength:
      typeof raw.typicalCycleLength === "number" ? raw.typicalCycleLength : 28,
    typicalPeriodLength:
      typeof raw.typicalPeriodLength === "number" ? raw.typicalPeriodLength : 5,
    lutealLength: typeof raw.lutealLength === "number" ? raw.lutealLength : 14,
    periodStarts,
    periodEnds,
    logs,
    alerts: {
      enabled: alertsRaw.enabled !== false,
      fertileSoon: alertsRaw.fertileSoon !== false,
      fertileStart: alertsRaw.fertileStart !== false,
      ovulationSoon: alertsRaw.ovulationSoon !== false,
      ovulationDay: alertsRaw.ovulationDay !== false,
      periodSoon: alertsRaw.periodSoon !== false,
      periodDay: alertsRaw.periodDay !== false,
      leadDays: typeof alertsRaw.leadDays === "number" ? alertsRaw.leadDays : 2,
      hour: typeof alertsRaw.hour === "number" ? alertsRaw.hour : 8,
    },
    notified,
  }
}

function readKey(key: string): TrackerState | null {
  const raw = window.localStorage.getItem(key)
  if (!raw) return null
  return normalizeState(JSON.parse(raw))
}

export function loadState(userId: string): TrackerState {
  if (typeof window === "undefined") return emptyState()
  try {
    const saved = readKey(storageKey(userId))
    if (saved) return saved

    const alreadyMigrated = window.localStorage.getItem(MIGRATED_KEY) === "1"
    if (!alreadyMigrated) {
      const legacy = readKey(LEGACY_KEY)
      if (legacy) {
        window.localStorage.setItem(storageKey(userId), JSON.stringify(legacy))
        window.localStorage.setItem(MIGRATED_KEY, "1")
        return legacy
      }
    }
    return emptyState()
  } catch {
    return emptyState()
  }
}

export function saveState(state: TrackerState, userId: string): void {
  window.localStorage.setItem(storageKey(userId), JSON.stringify(state))
}

export function exportState(state: TrackerState): string {
  return JSON.stringify(state, null, 2)
}

export function importState(text: string): TrackerState {
  return normalizeState(JSON.parse(text))
}

export { LEGACY_KEY, MIGRATED_KEY }
