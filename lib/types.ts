export type Flow = "spotting" | "light" | "medium" | "heavy"

export type DayLog = {
  date: string
  flow?: Flow
  symptoms: string[]
  note: string
}

export type AlertSettings = {
  enabled: boolean
  fertileSoon: boolean
  fertileStart: boolean
  ovulationSoon: boolean
  ovulationDay: boolean
  periodSoon: boolean
  periodDay: boolean
  leadDays: number
  hour: number
}

export type TrackerState = {
  version: 1
  setupComplete: boolean
  displayName: string
  typicalCycleLength: number
  typicalPeriodLength: number
  lutealLength: number
  periodStarts: string[]
  periodEnds: Record<string, string>
  logs: Record<string, DayLog>
  alerts: AlertSettings
  notified: Record<string, string>
}

export type DayKind =
  | "period"
  | "fertile"
  | "ovulation"
  | "luteal"
  | "follicular"
  | "none"

export type CycleWindow = {
  start: string
  nextStart: string
  periodEnd: string
  ovulation: string
  fertileStart: string
  fertileEnd: string
  length: number
  predicted: boolean
  late: boolean
}

export type Phase =
  | "period"
  | "fertile"
  | "ovulation"
  | "follicular"
  | "luteal"
  | "late"
  | "unknown"

export type Reminder = {
  id: string
  date: string
  kind: "fertile" | "ovulation" | "period"
  title: string
  body: string
}

export type CycleSnapshot = {
  today: string
  cycleDay: number | null
  phase: Phase
  phaseLabel: string
  averageCycleLength: number
  averagePeriodLength: number
  current: CycleWindow | null
  upcoming: CycleWindow[]
  nextPeriod: string | null
  daysUntilPeriod: number | null
  nextOvulation: string | null
  daysUntilOvulation: number | null
  fertileStart: string | null
  fertileEnd: string | null
  daysUntilFertile: number | null
  inFertileWindow: boolean
  periodLateDays: number
  reminders: Reminder[]
  todayReminders: Reminder[]
}
