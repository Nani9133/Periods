import { emptyState } from "./cycle"
import { isISODate } from "./dates"
import type { TrackerState } from "./types"

const STORAGE_KEY = "luna-cycle-v1"

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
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

export function loadState(): TrackerState {
  if (typeof window === "undefined") return emptyState()
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return emptyState()
    return normalizeState(JSON.parse(raw))
  } catch {
    return emptyState()
  }
}

export function saveState(state: TrackerState): void {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
}

export function exportState(state: TrackerState): string {
  return JSON.stringify(state, null, 2)
}

export function importState(text: string): TrackerState {
  return normalizeState(JSON.parse(text))
}

export { STORAGE_KEY }
