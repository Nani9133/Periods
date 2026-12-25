"use client"

import { useEffect, useMemo, useState, useSyncExternalStore } from "react"

import {
  SYMPTOMS,
  buildWindows,
  dayKind,
  emptyState,
  logPeriodEnd,
  logPeriodStart,
  removePeriodStart,
  snapshot,
  uniqueSorted,
  upsertLog,
} from "@/lib/cycle"
import {
  daysInMonth,
  formatLong,
  formatShort,
  mondayIndex,
  monthLabel,
  parseISODate,
  startOfMonth,
  todayISO,
  toISODate,
} from "@/lib/dates"
import {
  collectDue,
  ensureNotificationPermission,
  showReminder,
} from "@/lib/notify"
import {
  clearSession,
  loadSession,
  saveSession,
  type GoogleSession,
} from "@/lib/auth"
import { exportState, importState, loadState, saveState } from "@/lib/storage"
import type { DayKind, Flow, TrackerState } from "@/lib/types"

import { disableGoogleAutoSelect } from "./GoogleSignInButton"
import { LoginPage } from "./LoginPage"

type Tab = "today" | "calendar" | "log" | "alerts" | "more"

const FLOWS: Flow[] = ["spotting", "light", "medium", "heavy"]

function kindLabel(kind: DayKind): string {
  switch (kind) {
    case "period":
      return "Period"
    case "fertile":
      return "Fertile day"
    case "ovulation":
      return "Ovulation"
    case "luteal":
      return "Luteal phase"
    case "follicular":
      return "Follicular phase"
    default:
      return "No prediction yet"
  }
}

function countdown(days: number | null, zero: string, future: string, past: string) {
  if (days == null) return "Add a period start"
  if (days === 0) return zero
  if (days > 0) return `${days} ${future}`
  return `${Math.abs(days)} ${past}`
}

function subscribeToNothing() {
  return () => {}
}

function useIsClient() {
  return useSyncExternalStore(subscribeToNothing, () => true, () => false)
}

export function TrackerApp() {
  const isClient = useIsClient()
  const [session, setSession] = useState<GoogleSession | null | undefined>(undefined)

  if (isClient && session === undefined) {
    setSession(loadSession())
  }

  if (session === undefined) {
    return (
      <main className="app-shell">
        <p className="muted">Loading Periods…</p>
      </main>
    )
  }

  if (!session) {
    return (
      <LoginPage
        onSignedIn={(next) => {
          saveSession(next)
          setSession(next)
        }}
      />
    )
  }

  return (
    <SignedInTracker
      session={session}
      onSignOut={() => {
        clearSession()
        disableGoogleAutoSelect()
        setSession(null)
      }}
    />
  )
}

function SignedInTracker({
  session,
  onSignOut,
}: {
  session: GoogleSession
  onSignOut: () => void
}) {
  const isClient = useIsClient()
  const [state, setState] = useState<TrackerState | null>(null)
  const [tab, setTab] = useState<Tab>("today")
  const [today, setToday] = useState(todayISO)
  const [monthCursor, setMonthCursor] = useState(() => {
    const now = new Date()
    return { year: now.getFullYear(), month: now.getMonth() }
  })
  const [selectedDate, setSelectedDate] = useState(todayISO)
  const [setupName, setSetupName] = useState("")
  const [setupStart, setSetupStart] = useState(todayISO)
  const [setupCycle, setSetupCycle] = useState(28)
  const [setupPeriod, setSetupPeriod] = useState(5)
  const [notice, setNotice] = useState("")
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">(
    "default",
  )

  if (isClient && state === null) {
    const loaded = loadState(session.sub)
    if (!loaded.displayName && session.name) loaded.displayName = session.name
    setState(loaded)
    setSetupName(loaded.displayName)
    setSetupCycle(loaded.typicalCycleLength)
    setSetupPeriod(loaded.typicalPeriodLength)
    if (loaded.periodStarts.length > 0) {
      setSetupStart(uniqueSorted(loaded.periodStarts).at(-1) ?? todayISO())
    }
    setPermission(
      "Notification" in window ? Notification.permission : "unsupported",
    )
  }

  useEffect(() => {
    if (!state) return
    saveState(state, session.sub)
  }, [state, session.sub])

  useEffect(() => {
    const tick = () => setToday(todayISO())
    const id = window.setInterval(tick, 60_000)
    return () => window.clearInterval(id)
  }, [])

  const activeState = state ?? emptyState()
  const view = useMemo(() => snapshot(activeState, today), [activeState, today])
  const windows = useMemo(() => buildWindows(activeState, today), [activeState, today])

  useEffect(() => {
    if (!state?.setupComplete) return

    const fire = () => {
      if (!state) return
      const now = new Date()
      const due = collectDue(state, todayISO(now), now.getHours())
      if (due.length === 0) return
      if (typeof Notification === "undefined" || Notification.permission !== "granted") {
        return
      }
      for (const reminder of due) showReminder(reminder)
      setState((current) => {
        if (!current) return current
        const notified = { ...current.notified }
        for (const reminder of due) notified[reminder.id] = todayISO(now)
        return { ...current, notified }
      })
    }

    fire()
    const id = window.setInterval(fire, 60_000)
    const onVisible = () => {
      if (document.visibilityState === "visible") fire()
    }
    document.addEventListener("visibilitychange", onVisible)
    return () => {
      window.clearInterval(id)
      document.removeEventListener("visibilitychange", onVisible)
    }
  }, [state])

  function update(next: TrackerState) {
    setState(next)
  }

  async function enableAlerts() {
    const result = await ensureNotificationPermission()
    setPermission(result)
    if (result === "granted") {
      setNotice("Alerts are on. Periods will notify you on fertile, ovulation, and period days.")
    } else if (result === "denied") {
      setNotice("Notifications are blocked in this browser. In-app alerts still appear on the Alerts tab.")
    }
  }

  function finishSetup() {
    if (!state) return
    let next = {
      ...state,
      setupComplete: true,
      displayName: setupName.trim(),
      typicalCycleLength: setupCycle,
      typicalPeriodLength: setupPeriod,
    }
    next = logPeriodStart(next, setupStart)
    update(next)
    setSelectedDate(todayISO())
  }

  if (!state) {
    return (
      <main className="app-shell">
        <p className="muted">Loading Periods…</p>
      </main>
    )
  }

  if (!state.setupComplete) {
    return (
      <main className="app-shell">
        <p className="muted" style={{ letterSpacing: "0.16em", fontSize: 12, fontWeight: 800 }}>
          PERIODS
        </p>
        <h1 style={{ fontSize: 40, lineHeight: 1.05, margin: "10px 0 8px" }}>
          Track your cycle, fertile days, and ovulation.
        </h1>
        <p className="muted">
          Log period starts and Periods estimates your next period, fertile window, and ovulation day.
        </p>
        <section className="card" style={{ padding: 18, marginTop: 22, display: "grid", gap: 14 }}>
          <label>
            <div className="muted" style={{ fontSize: 13, marginBottom: 6 }}>Your name</div>
            <input
              className="field"
              value={setupName}
              onChange={(event) => setSetupName(event.target.value)}
              placeholder="Optional"
            />
          </label>
          <label>
            <div className="muted" style={{ fontSize: 13, marginBottom: 6 }}>First day of your last period</div>
            <input
              className="field"
              type="date"
              value={setupStart}
              onChange={(event) => setSetupStart(event.target.value)}
            />
          </label>
          <label>
            <div className="muted" style={{ fontSize: 13, marginBottom: 6 }}>Typical cycle length</div>
            <input
              className="field"
              type="number"
              min={18}
              max={60}
              value={setupCycle}
              onChange={(event) => setSetupCycle(Number(event.target.value))}
            />
          </label>
          <label>
            <div className="muted" style={{ fontSize: 13, marginBottom: 6 }}>Typical period length</div>
            <input
              className="field"
              type="number"
              min={2}
              max={12}
              value={setupPeriod}
              onChange={(event) => setSetupPeriod(Number(event.target.value))}
            />
          </label>
          <button className="primary" type="button" onClick={finishSetup}>
            Start tracking
          </button>
        </section>
        <p className="muted" style={{ fontSize: 12, marginTop: 16 }}>
          Periods uses the calendar method. It is an estimate, not medical advice or contraception.
        </p>
      </main>
    )
  }

  const selectedKind = dayKind(state, windows, selectedDate)
  const selectedLog = state.logs[selectedDate] ?? {
    date: selectedDate,
    symptoms: [],
    note: "",
  }
  const greeting = state.displayName ? `Hi ${state.displayName}` : "Today"

  return (
    <main className="app-shell">
      {tab === "today" && (
        <section>
          <p className="muted" style={{ margin: 0 }}>{greeting}</p>
          <h1 style={{ margin: "4px 0 16px", fontSize: 34 }}>{formatLong(today)}</h1>

          <div className="card" style={{ padding: 20 }}>
            <p className="muted" style={{ margin: 0, fontSize: 13 }}>Cycle day {view.cycleDay}</p>
            <h2 style={{ margin: "6px 0 8px", fontSize: 30 }}>{view.phaseLabel}</h2>
            <p className="muted" style={{ margin: 0 }}>
              Average cycle {view.averageCycleLength} days · period {view.averagePeriodLength} days
            </p>
          </div>

          {view.todayReminders.length > 0 && (
            <div className="card" style={{ padding: 16, marginTop: 12, background: "var(--gold-soft)" }}>
              <strong>Alert for today</strong>
              {view.todayReminders.map((item) => (
                <p key={item.id} style={{ margin: "8px 0 0" }}>{item.body}</p>
              ))}
            </div>
          )}

          <div style={{ display: "grid", gap: 10, marginTop: 12 }}>
            <article className="card" style={{ padding: 16 }}>
              <p className="muted" style={{ margin: 0, fontSize: 13 }}>Next period</p>
              <strong style={{ fontSize: 20 }}>{view.nextPeriod ? formatLong(view.nextPeriod) : "—"}</strong>
              <p className="muted" style={{ margin: "6px 0 0" }}>
                {countdown(view.daysUntilPeriod, "Expected today", "days away", "days late")}
              </p>
            </article>
            <article className="card" style={{ padding: 16 }}>
              <p className="muted" style={{ margin: 0, fontSize: 13 }}>Fertile window</p>
              <strong style={{ fontSize: 20 }}>
                {view.fertileStart && view.fertileEnd
                  ? `${formatShort(view.fertileStart)} – ${formatShort(view.fertileEnd)}`
                  : "—"}
              </strong>
              <p className="muted" style={{ margin: "6px 0 0" }}>
                {view.inFertileWindow
                  ? "You are in your fertile window now"
                  : countdown(view.daysUntilFertile, "Starts today", "days until fertile days", "days ago")}
              </p>
            </article>
            <article className="card" style={{ padding: 16 }}>
              <p className="muted" style={{ margin: 0, fontSize: 13 }}>Ovulation</p>
              <strong style={{ fontSize: 20 }}>
                {view.nextOvulation ? formatLong(view.nextOvulation) : "—"}
              </strong>
              <p className="muted" style={{ margin: "6px 0 0" }}>
                {countdown(view.daysUntilOvulation, "Estimated today", "days away", "days ago")}
              </p>
            </article>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: 14 }}>
            <button
              className="primary"
              type="button"
              onClick={() => {
                update(logPeriodStart(state, today))
                setNotice("Period start saved for today.")
              }}
            >
              Period started
            </button>
            <button
              className="secondary"
              type="button"
              onClick={() => {
                update(logPeriodEnd(state, today))
                setNotice("Period end saved for today.")
              }}
            >
              Period ended
            </button>
          </div>
        </section>
      )}

      {tab === "calendar" && (
        <CalendarView
          state={state}
          windows={windows}
          today={today}
          monthCursor={monthCursor}
          selectedDate={selectedDate}
          onMonthChange={setMonthCursor}
          onSelect={setSelectedDate}
        />
      )}

      {tab === "log" && (
        <section>
          <h1 style={{ marginTop: 0 }}>Log today</h1>
          <p className="muted">{formatLong(today)}</p>
          <LogForm
            date={today}
            log={state.logs[today] ?? { date: today, symptoms: [], note: "" }}
            onChange={(patch) => update(upsertLog(state, today, patch))}
            onPeriodStart={() => update(logPeriodStart(state, today))}
            onPeriodEnd={() => update(logPeriodEnd(state, today))}
          />
        </section>
      )}

      {tab === "alerts" && (
        <section>
          <h1 style={{ marginTop: 0 }}>Alerts</h1>
          <p className="muted">
            Periods reminds you before fertile days, on ovulation day, and when your period is due.
          </p>
          <div className="card" style={{ padding: 16, display: "grid", gap: 12 }}>
            <label style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
              <span>Enable alerts</span>
              <input
                type="checkbox"
                checked={state.alerts.enabled}
                onChange={(event) =>
                  update({
                    ...state,
                    alerts: { ...state.alerts, enabled: event.target.checked },
                  })
                }
              />
            </label>
            {(
              [
                ["fertileSoon", "Fertile window coming soon"],
                ["fertileStart", "Fertile window starts"],
                ["ovulationSoon", "Ovulation tomorrow"],
                ["ovulationDay", "Ovulation day"],
                ["periodSoon", "Period coming soon"],
                ["periodDay", "Period expected"],
              ] as const
            ).map(([key, label]) => (
              <label key={key} style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
                <span>{label}</span>
                <input
                  type="checkbox"
                  checked={state.alerts[key]}
                  onChange={(event) =>
                    update({
                      ...state,
                      alerts: { ...state.alerts, [key]: event.target.checked },
                    })
                  }
                />
              </label>
            ))}
            <label>
              <div className="muted" style={{ fontSize: 13, marginBottom: 6 }}>Remind me this many days before</div>
              <input
                className="field"
                type="number"
                min={1}
                max={7}
                value={state.alerts.leadDays}
                onChange={(event) =>
                  update({
                    ...state,
                    alerts: { ...state.alerts, leadDays: Number(event.target.value) },
                  })
                }
              />
            </label>
            <label>
              <div className="muted" style={{ fontSize: 13, marginBottom: 6 }}>Alert hour</div>
              <input
                className="field"
                type="number"
                min={0}
                max={23}
                value={state.alerts.hour}
                onChange={(event) =>
                  update({
                    ...state,
                    alerts: { ...state.alerts, hour: Number(event.target.value) },
                  })
                }
              />
            </label>
            <button className="primary" type="button" onClick={() => void enableAlerts()}>
              {permission === "granted" ? "Notifications allowed" : "Allow browser notifications"}
            </button>
            <p className="muted" style={{ margin: 0, fontSize: 12 }}>
              Browser alerts fire when Periods is open or installed. Keep this page available on your phone for the daily reminder.
            </p>
          </div>

          <h2 style={{ fontSize: 22, margin: "22px 0 10px" }}>Upcoming</h2>
          <div style={{ display: "grid", gap: 10 }}>
            {view.reminders
              .filter((item) => item.date >= today)
              .slice(0, 10)
              .map((item) => (
                <article key={item.id} className="card" style={{ padding: 14 }}>
                  <p className="muted" style={{ margin: 0, fontSize: 12 }}>{formatLong(item.date)}</p>
                  <strong>{item.title}</strong>
                  <p className="muted" style={{ margin: "6px 0 0" }}>{item.body}</p>
                </article>
              ))}
          </div>
        </section>
      )}

      {tab === "more" && (
        <section>
          <h1 style={{ marginTop: 0 }}>Settings</h1>
          <div className="card account" style={{ padding: 16, marginBottom: 12 }}>
            {session.picture ? (
              // Google profile photos are remote and already sized for this chip.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={session.picture} alt="" width={40} height={40} referrerPolicy="no-referrer" />
            ) : (
              <div className="account-fallback">{(session.name || session.email).slice(0, 1).toUpperCase()}</div>
            )}
            <div>
              <strong>{session.name || "Google account"}</strong>
              <p className="muted" style={{ margin: "4px 0 0", fontSize: 13 }}>{session.email}</p>
            </div>
          </div>
          <button className="secondary" type="button" onClick={onSignOut} style={{ width: "100%", marginBottom: 12 }}>
            Sign out
          </button>
          <div className="card" style={{ padding: 16, display: "grid", gap: 12 }}>
            <label>
              <div className="muted" style={{ fontSize: 13, marginBottom: 6 }}>Name</div>
              <input
                className="field"
                value={state.displayName}
                onChange={(event) => update({ ...state, displayName: event.target.value })}
              />
            </label>
            <label>
              <div className="muted" style={{ fontSize: 13, marginBottom: 6 }}>Typical cycle length</div>
              <input
                className="field"
                type="number"
                min={18}
                max={60}
                value={state.typicalCycleLength}
                onChange={(event) =>
                  update({ ...state, typicalCycleLength: Number(event.target.value) })
                }
              />
            </label>
            <label>
              <div className="muted" style={{ fontSize: 13, marginBottom: 6 }}>Typical period length</div>
              <input
                className="field"
                type="number"
                min={2}
                max={12}
                value={state.typicalPeriodLength}
                onChange={(event) =>
                  update({ ...state, typicalPeriodLength: Number(event.target.value) })
                }
              />
            </label>
            <label>
              <div className="muted" style={{ fontSize: 13, marginBottom: 6 }}>Luteal phase length</div>
              <input
                className="field"
                type="number"
                min={10}
                max={16}
                value={state.lutealLength}
                onChange={(event) =>
                  update({ ...state, lutealLength: Number(event.target.value) })
                }
              />
            </label>
          </div>

          <h2 style={{ fontSize: 22, margin: "22px 0 10px" }}>Period history</h2>
          <div style={{ display: "grid", gap: 8 }}>
            {uniqueSorted(state.periodStarts)
              .slice()
              .reverse()
              .map((start) => (
                <article
                  key={start}
                  className="card"
                  style={{ padding: 14, display: "flex", justifyContent: "space-between", gap: 12 }}
                >
                  <div>
                    <strong>{formatLong(start)}</strong>
                    <p className="muted" style={{ margin: "4px 0 0", fontSize: 13 }}>
                      {state.periodEnds[start]
                        ? `Ended ${formatShort(state.periodEnds[start])}`
                        : "End date not logged"}
                    </p>
                  </div>
                  <button
                    className="secondary"
                    type="button"
                    onClick={() => update(removePeriodStart(state, start))}
                  >
                    Remove
                  </button>
                </article>
              ))}
          </div>

          <h2 style={{ fontSize: 22, margin: "22px 0 10px" }}>Backup</h2>
          <div className="card" style={{ padding: 16, display: "grid", gap: 10 }}>
            <button
              className="secondary"
              type="button"
              onClick={() => {
                const blob = new Blob([exportState(state)], { type: "application/json" })
                const url = URL.createObjectURL(blob)
                const link = document.createElement("a")
                link.href = url
                link.download = "luna-cycle-backup.json"
                link.click()
                URL.revokeObjectURL(url)
              }}
            >
              Export backup
            </button>
            <label className="secondary" style={{ textAlign: "center" }}>
              Import backup
              <input
                type="file"
                accept="application/json"
                hidden
                onChange={async (event) => {
                  const file = event.target.files?.[0]
                  if (!file) return
                  try {
                    update(importState(await file.text()))
                    setNotice("Backup restored.")
                  } catch {
                    setNotice("That backup file could not be read.")
                  }
                }}
              />
            </label>
            <p className="muted" style={{ margin: 0, fontSize: 12 }}>
              Cycle data stays in this browser unless you export a backup.
            </p>
          </div>

          <p className="muted" style={{ fontSize: 12, marginTop: 18 }}>
            Periods estimates fertile days and ovulation from logged cycles. Use it as a tracker, not as medical advice or birth control.
          </p>
        </section>
      )}

      {notice && (
        <p className="card notice" style={{ padding: 12, fontSize: 13 }}>
          {notice}
        </p>
      )}

      {tab === "calendar" && (
        <div className="card" style={{ padding: 16, marginTop: 12 }}>
          <p className="muted" style={{ margin: 0 }}>{formatLong(selectedDate)}</p>
          <h2 style={{ margin: "4px 0 10px" }}>{kindLabel(selectedKind)}</h2>
          <LogForm
            date={selectedDate}
            log={selectedLog}
            onChange={(patch) => update(upsertLog(state, selectedDate, patch))}
            onPeriodStart={() => update(logPeriodStart(state, selectedDate))}
            onPeriodEnd={() => update(logPeriodEnd(state, selectedDate))}
          />
        </div>
      )}

      <nav className="nav">
        {(
          [
            ["today", "Today"],
            ["calendar", "Calendar"],
            ["log", "Log"],
            ["alerts", "Alerts"],
            ["more", "More"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            data-on={tab === id}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </nav>
    </main>
  )
}

function CalendarView({
  state,
  windows,
  today,
  monthCursor,
  selectedDate,
  onMonthChange,
  onSelect,
}: {
  state: TrackerState
  windows: ReturnType<typeof buildWindows>
  today: string
  monthCursor: { year: number; month: number }
  selectedDate: string
  onMonthChange: (value: { year: number; month: number }) => void
  onSelect: (date: string) => void
}) {
  const first = startOfMonth(monthCursor.year, monthCursor.month)
  const blanks = mondayIndex(first)
  const count = daysInMonth(monthCursor.year, monthCursor.month)
  const cells: Array<string | null> = [
    ...Array.from({ length: blanks }, () => null),
    ...Array.from({ length: count }, (_, index) =>
      toISODate(new Date(monthCursor.year, monthCursor.month, index + 1)),
    ),
  ]

  function shift(delta: number) {
    const date = new Date(monthCursor.year, monthCursor.month + delta, 1)
    onMonthChange({ year: date.getFullYear(), month: date.getMonth() })
  }

  return (
    <section>
      <div className="month-nav">
        <button className="secondary" type="button" onClick={() => shift(-1)}>Prev</button>
        <h1>{monthLabel(monthCursor.year, monthCursor.month)}</h1>
        <button className="secondary" type="button" onClick={() => shift(1)}>Next</button>
      </div>
      <div className="legend" style={{ margin: "14px 0" }}>
        <span><i className="dot" style={{ background: "var(--rose)" }} />Period</span>
        <span><i className="dot" style={{ background: "var(--teal)" }} />Fertile</span>
        <span><i className="dot" style={{ background: "var(--gold)" }} />Ovulation</span>
        <span><i className="dot" style={{ background: "var(--luteal)" }} />Luteal</span>
      </div>
      <div className="card" style={{ padding: 12 }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 4, marginBottom: 6 }}>
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((label) => (
            <div key={label} className="muted" style={{ textAlign: "center", fontSize: 11, fontWeight: 800 }}>
              {label}
            </div>
          ))}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 4 }}>
          {cells.map((date, index) =>
            date ? (
              <button
                key={date}
                className="day"
                type="button"
                data-kind={dayKind(state, windows, date)}
                data-today={date === today}
                data-selected={date === selectedDate}
                onClick={() => onSelect(date)}
              >
                {parseISODate(date).getDate()}
              </button>
            ) : (
              <div key={`blank-${index}`} />
            ),
          )}
        </div>
      </div>
      <p className="muted" style={{ fontSize: 13 }}>
        Selected day is {kindLabel(dayKind(state, windows, selectedDate)).toLowerCase()}.
        {selectedDate === today
          ? " This is today."
          : diffSafe(today, selectedDate) < 0
            ? ` ${Math.abs(diffSafe(today, selectedDate))} days ago.`
            : ` In ${diffSafe(today, selectedDate)} days.`}
      </p>
    </section>
  )
}

function diffSafe(today: string, selected: string): number {
  const start = parseISODate(today).getTime()
  const end = parseISODate(selected).getTime()
  return Math.round((end - start) / 86_400_000)
}

function LogForm({
  date,
  log,
  onChange,
  onPeriodStart,
  onPeriodEnd,
}: {
  date: string
  log: { date: string; flow?: Flow; symptoms: string[]; note: string }
  onChange: (patch: { flow?: Flow; symptoms?: string[]; note?: string }) => void
  onPeriodStart: () => void
  onPeriodEnd: () => void
}) {
  return (
    <div className="card" style={{ padding: 16, display: "grid", gap: 12 }}>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <button className="primary" type="button" onClick={onPeriodStart}>
          Period started
        </button>
        <button className="secondary" type="button" onClick={onPeriodEnd}>
          Period ended
        </button>
      </div>
      <div>
        <p className="muted" style={{ margin: "0 0 8px", fontSize: 13 }}>Flow</p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {FLOWS.map((flow) => (
            <button
              key={flow}
              className="chip"
              type="button"
              data-on={log.flow === flow}
              onClick={() => onChange({ flow: log.flow === flow ? undefined : flow })}
            >
              {flow}
            </button>
          ))}
        </div>
      </div>
      <div>
        <p className="muted" style={{ margin: "0 0 8px", fontSize: 13 }}>Symptoms</p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {SYMPTOMS.map((symptom) => {
            const on = log.symptoms.includes(symptom)
            return (
              <button
                key={symptom}
                className="chip"
                type="button"
                data-on={on}
                onClick={() =>
                  onChange({
                    symptoms: on
                      ? log.symptoms.filter((item) => item !== symptom)
                      : [...log.symptoms, symptom],
                  })
                }
              >
                {symptom}
              </button>
            )
          })}
        </div>
      </div>
      <label>
        <div className="muted" style={{ fontSize: 13, marginBottom: 6 }}>Note</div>
        <textarea
          className="field"
          rows={3}
          value={log.note}
          onChange={(event) => onChange({ note: event.target.value })}
          placeholder={`How did ${formatLong(date)} feel?`}
        />
      </label>
    </div>
  )
}
