import {
  addDays,
  clamp,
  compareISO,
  diffDays,
  formatLong,
  todayISO,
} from "./dates"
import type {
  CycleSnapshot,
  CycleWindow,
  DayKind,
  DayLog,
  Phase,
  Reminder,
  TrackerState,
} from "./types"

export const SYMPTOMS = [
  "Cramps",
  "Headache",
  "Bloating",
  "Tender breasts",
  "Mood changes",
  "Fatigue",
  "Acne",
  "Back pain",
  "Nausea",
  "Cravings",
] as const

export const DEFAULT_ALERTS = {
  enabled: true,
  fertileSoon: true,
  fertileStart: true,
  ovulationSoon: true,
  ovulationDay: true,
  periodSoon: true,
  periodDay: true,
  leadDays: 2,
  hour: 8,
}

export function emptyState(): TrackerState {
  return {
    version: 1,
    setupComplete: false,
    displayName: "",
    typicalCycleLength: 28,
    typicalPeriodLength: 5,
    lutealLength: 14,
    periodStarts: [],
    periodEnds: {},
    logs: {},
    alerts: { ...DEFAULT_ALERTS },
    notified: {},
  }
}

export function uniqueSorted(dates: string[]): string[] {
  return [...new Set(dates)].sort(compareISO)
}

export function averageCycleLength(state: TrackerState): number {
  const starts = uniqueSorted(state.periodStarts)
  const gaps: number[] = []
  for (let i = 1; i < starts.length; i += 1) {
    const gap = diffDays(starts[i - 1], starts[i])
    if (gap >= 18 && gap <= 60) gaps.push(gap)
  }
  const recent = gaps.slice(-6)
  if (recent.length === 0) return clamp(state.typicalCycleLength, 18, 60)
  const mean = recent.reduce((sum, gap) => sum + gap, 0) / recent.length
  return clamp(Math.round(mean), 18, 60)
}

export function averagePeriodLength(state: TrackerState): number {
  const lengths: number[] = []
  for (const start of uniqueSorted(state.periodStarts)) {
    const end = state.periodEnds[start]
    if (!end) continue
    const length = diffDays(start, end) + 1
    if (length >= 2 && length <= 12) lengths.push(length)
  }
  const recent = lengths.slice(-6)
  if (recent.length === 0) return clamp(state.typicalPeriodLength, 2, 12)
  const mean = recent.reduce((sum, length) => sum + length, 0) / recent.length
  return clamp(Math.round(mean), 2, 12)
}

function periodEndFor(
  state: TrackerState,
  start: string,
  nextStart: string,
  periodLength: number,
): string {
  const loggedEnd = state.periodEnds[start]
  const fallback = addDays(start, periodLength - 1)
  const end = loggedEnd && compareISO(loggedEnd, start) >= 0 ? loggedEnd : fallback
  const lastPossible = addDays(nextStart, -1)
  return compareISO(end, lastPossible) > 0 ? lastPossible : end
}

function windowFromStart(
  state: TrackerState,
  start: string,
  nextStart: string,
  predicted: boolean,
  late: boolean,
  cycleLength: number,
  periodLength: number,
): CycleWindow {
  const luteal = clamp(state.lutealLength, 10, 16)
  const ovulationOffset = Math.max(8, cycleLength - luteal - 1)
  const ovulation = addDays(start, ovulationOffset)
  const fertileStart = addDays(ovulation, -5)
  return {
    start,
    nextStart,
    periodEnd: periodEndFor(state, start, nextStart, periodLength),
    ovulation,
    fertileStart,
    fertileEnd: ovulation,
    length: cycleLength,
    predicted,
    late,
  }
}

export function buildWindows(
  state: TrackerState,
  today: string,
  futureCycles = 6,
): CycleWindow[] {
  const starts = uniqueSorted(state.periodStarts)
  if (starts.length === 0) return []

  const cycleLength = averageCycleLength(state)
  const periodLength = averagePeriodLength(state)
  const windows: CycleWindow[] = []

  for (let i = 0; i < starts.length; i += 1) {
    const start = starts[i]
    const recordedNext = starts[i + 1]
    const expectedNext = addDays(start, cycleLength)
    const isLast = i === starts.length - 1
    const late = isLast && compareISO(today, expectedNext) >= 0
    const nextStart = recordedNext ?? expectedNext
    const length = recordedNext ? diffDays(start, recordedNext) : cycleLength
    windows.push(
      windowFromStart(
        state,
        start,
        nextStart,
        false,
        late,
        length,
        periodLength,
      ),
    )
  }

  let cursor = windows[windows.length - 1]
  for (let i = 0; i < futureCycles; i += 1) {
    const start = cursor.nextStart
    const nextStart = addDays(start, cycleLength)
    const predicted = windowFromStart(
      state,
      start,
      nextStart,
      true,
      false,
      cycleLength,
      periodLength,
    )
    windows.push(predicted)
    cursor = predicted
  }

  return windows
}

export function windowForDate(
  windows: CycleWindow[],
  date: string,
): CycleWindow | null {
  for (let i = windows.length - 1; i >= 0; i -= 1) {
    const window = windows[i]
    if (compareISO(date, window.start) >= 0 && compareISO(date, window.nextStart) < 0) {
      return window
    }
  }
  return windows[0] ?? null
}

export function dayKind(
  state: TrackerState,
  windows: CycleWindow[],
  date: string,
): DayKind {
  const window = windowForDate(windows, date)
  if (!window) return "none"

  if (compareISO(date, window.start) >= 0 && compareISO(date, window.periodEnd) <= 0) {
    return "period"
  }
  if (date === window.ovulation) return "ovulation"
  if (
    compareISO(date, window.fertileStart) >= 0 &&
    compareISO(date, window.fertileEnd) <= 0
  ) {
    return "fertile"
  }
  if (compareISO(date, window.ovulation) > 0) return "luteal"
  return "follicular"
}

function phaseLabel(phase: Phase, lateDays: number): string {
  switch (phase) {
    case "period":
      return "Period"
    case "fertile":
      return "Fertile window"
    case "ovulation":
      return "Ovulation day"
    case "follicular":
      return "Follicular phase"
    case "luteal":
      return "Luteal phase"
    case "late":
      return lateDays === 1 ? "Period is 1 day late" : `Period is ${lateDays} days late`
    default:
      return "Add a period start to begin"
  }
}

function reminder(
  id: string,
  date: string,
  kind: Reminder["kind"],
  title: string,
  body: string,
): Reminder {
  return { id, date, kind, title, body }
}

export function buildReminders(
  state: TrackerState,
  windows: CycleWindow[],
  today: string,
): Reminder[] {
  if (!state.alerts.enabled || windows.length === 0) return []

  const lead = clamp(state.alerts.leadDays, 1, 7)
  const reminders: Reminder[] = []
  const horizonStart = addDays(today, -1)
  const horizonEnd = addDays(today, 45)

  for (const window of windows) {
    if (compareISO(window.nextStart, horizonStart) < 0) continue
    if (compareISO(window.start, horizonEnd) > 0) continue

    const fertileSoon = addDays(window.fertileStart, -lead)
    if (state.alerts.fertileSoon) {
      reminders.push(
        reminder(
          `fertile-soon-${window.fertileStart}`,
          fertileSoon,
          "fertile",
          "Fertile window is coming",
          `Your fertile window is expected to start on ${formatLong(window.fertileStart)}.`,
        ),
      )
    }
    if (state.alerts.fertileStart) {
      reminders.push(
        reminder(
          `fertile-start-${window.fertileStart}`,
          window.fertileStart,
          "fertile",
          "Fertile window starts today",
          `Fertile days run through ${formatLong(window.fertileEnd)}. Ovulation is expected on ${formatLong(window.ovulation)}.`,
        ),
      )
    }
    if (state.alerts.ovulationSoon) {
      reminders.push(
        reminder(
          `ovulation-soon-${window.ovulation}`,
          addDays(window.ovulation, -1),
          "ovulation",
          "Ovulation is tomorrow",
          `Ovulation is expected on ${formatLong(window.ovulation)}.`,
        ),
      )
    }
    if (state.alerts.ovulationDay) {
      reminders.push(
        reminder(
          `ovulation-day-${window.ovulation}`,
          window.ovulation,
          "ovulation",
          "Ovulation day",
          "Today is your estimated ovulation day.",
        ),
      )
    }

    const periodDate = window.nextStart
    if (state.alerts.periodSoon) {
      reminders.push(
        reminder(
          `period-soon-${periodDate}`,
          addDays(periodDate, -lead),
          "period",
          "Period is coming",
          `Your next period is expected on ${formatLong(periodDate)}.`,
        ),
      )
    }
    if (state.alerts.periodDay) {
      reminders.push(
        reminder(
          `period-day-${periodDate}`,
          periodDate,
          "period",
          "Period expected today",
          "Log a new period start when bleeding begins so predictions stay accurate.",
        ),
      )
    }
  }

  const unique = new Map<string, Reminder>()
  for (const item of reminders) unique.set(item.id, item)
  return [...unique.values()]
    .filter((item) => compareISO(item.date, horizonStart) >= 0)
    .sort((a, b) => compareISO(a.date, b.date) || a.id.localeCompare(b.id))
}

export function snapshot(
  state: TrackerState,
  today = todayISO(),
): CycleSnapshot {
  const windows = buildWindows(state, today)
  const averageCycle = averageCycleLength(state)
  const averagePeriod = averagePeriodLength(state)
  const starts = uniqueSorted(state.periodStarts)
  const lastStart = starts[starts.length - 1]
  const current =
    lastStart == null
      ? null
      : windows.find((window) => window.start === lastStart) ?? null

  const reminders = buildReminders(state, windows, today)
  const todayReminders = reminders.filter((item) => item.date === today)

  if (!current || !lastStart) {
    return {
      today,
      cycleDay: null,
      phase: "unknown",
      phaseLabel: phaseLabel("unknown", 0),
      averageCycleLength: averageCycle,
      averagePeriodLength: averagePeriod,
      current: null,
      upcoming: [],
      nextPeriod: null,
      daysUntilPeriod: null,
      nextOvulation: null,
      daysUntilOvulation: null,
      fertileStart: null,
      fertileEnd: null,
      daysUntilFertile: null,
      inFertileWindow: false,
      periodLateDays: 0,
      reminders,
      todayReminders,
    }
  }

  const cycleDay = diffDays(lastStart, today) + 1
  const expectedNext = addDays(lastStart, averageCycle)
  const periodLateDays =
    compareISO(today, expectedNext) >= 0 ? diffDays(expectedNext, today) : 0
  const kind = dayKind(state, windows, today)
  const phase: Phase =
    periodLateDays > 0
      ? "late"
      : kind === "none"
        ? "unknown"
        : kind

  const nextPeriod = periodLateDays > 0 ? expectedNext : current.nextStart
  const futureOvulation =
    windows.find(
      (window) => compareISO(window.ovulation, today) >= 0,
    )?.ovulation ?? null
  const activeFertile =
    windows.find(
      (window) =>
        compareISO(today, window.fertileStart) >= 0 &&
        compareISO(today, window.fertileEnd) <= 0,
    ) ??
    windows.find((window) => compareISO(window.fertileStart, today) > 0) ??
    null

  const inFertileWindow = Boolean(
    activeFertile &&
      compareISO(today, activeFertile.fertileStart) >= 0 &&
      compareISO(today, activeFertile.fertileEnd) <= 0,
  )

  return {
    today,
    cycleDay: Math.max(1, cycleDay),
    phase,
    phaseLabel: phaseLabel(phase, periodLateDays),
    averageCycleLength: averageCycle,
    averagePeriodLength: averagePeriod,
    current,
    upcoming: windows.filter((window) => window.predicted).slice(0, 4),
    nextPeriod,
    daysUntilPeriod: diffDays(today, nextPeriod),
    nextOvulation: futureOvulation,
    daysUntilOvulation: futureOvulation ? diffDays(today, futureOvulation) : null,
    fertileStart: activeFertile?.fertileStart ?? null,
    fertileEnd: activeFertile?.fertileEnd ?? null,
    daysUntilFertile: activeFertile
      ? Math.max(0, diffDays(today, activeFertile.fertileStart))
      : null,
    inFertileWindow,
    periodLateDays,
    reminders,
    todayReminders,
  }
}

export function logPeriodStart(state: TrackerState, date: string): TrackerState {
  return {
    ...state,
    periodStarts: uniqueSorted([...state.periodStarts, date]),
  }
}

export function removePeriodStart(state: TrackerState, date: string): TrackerState {
  const periodEnds = { ...state.periodEnds }
  delete periodEnds[date]
  return {
    ...state,
    periodStarts: state.periodStarts.filter((item) => item !== date),
    periodEnds,
  }
}

export function logPeriodEnd(state: TrackerState, date: string): TrackerState {
  const starts = uniqueSorted(state.periodStarts).filter(
    (start) => compareISO(start, date) <= 0,
  )
  const start = starts[starts.length - 1]
  if (!start) return state
  return {
    ...state,
    periodEnds: { ...state.periodEnds, [start]: date },
  }
}

export function upsertLog(
  state: TrackerState,
  date: string,
  patch: Partial<DayLog>,
): TrackerState {
  const current = state.logs[date] ?? { date, symptoms: [], note: "" }
  const next: DayLog = {
    ...current,
    ...patch,
    date,
    symptoms: patch.symptoms ?? current.symptoms,
    note: patch.note ?? current.note,
  }
  return {
    ...state,
    logs: { ...state.logs, [date]: next },
  }
}

export function dueNotifications(
  state: TrackerState,
  today: string,
  hour: number,
): Reminder[] {
  if (!state.alerts.enabled) return []
  if (hour < state.alerts.hour) return []
  return snapshot(state, today).todayReminders.filter(
    (item) => state.notified[item.id] !== today,
  )
}
