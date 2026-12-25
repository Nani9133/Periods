import assert from "node:assert/strict"
import { describe, it } from "node:test"

import {
  averageCycleLength,
  buildWindows,
  dayKind,
  dueNotifications,
  emptyState,
  logPeriodEnd,
  logPeriodStart,
  snapshot,
} from "./cycle"

function seeded() {
  let state = emptyState()
  state = {
    ...state,
    setupComplete: true,
    typicalCycleLength: 28,
    typicalPeriodLength: 5,
    lutealLength: 14,
  }
  state = logPeriodStart(state, "2026-12-01")
  return state
}

describe("cycle predictions", () => {
  it("places ovulation on day 14 of a 28-day cycle", () => {
    const state = seeded()
    const windows = buildWindows(state, "2026-12-10")
    const current = windows[0]
    assert.equal(current.start, "2026-12-01")
    assert.equal(current.ovulation, "2026-12-14")
    assert.equal(current.fertileStart, "2026-12-09")
    assert.equal(current.fertileEnd, "2026-12-14")
    assert.equal(current.periodEnd, "2026-12-05")
    assert.equal(current.nextStart, "2026-12-29")
  })

  it("labels period, fertile, ovulation, and luteal days", () => {
    const state = seeded()
    const windows = buildWindows(state, "2026-12-10")
    assert.equal(dayKind(state, windows, "2026-12-03"), "period")
    assert.equal(dayKind(state, windows, "2026-12-07"), "follicular")
    assert.equal(dayKind(state, windows, "2026-12-10"), "fertile")
    assert.equal(dayKind(state, windows, "2026-12-14"), "ovulation")
    assert.equal(dayKind(state, windows, "2026-12-20"), "luteal")
  })

  it("averages recent cycle lengths from logged starts", () => {
    let state = seeded()
    state = logPeriodStart(state, "2026-12-30")
    state = logPeriodStart(state, "2027-01-29")
    assert.equal(averageCycleLength(state), 30)
  })

  it("uses a logged period end", () => {
    let state = seeded()
    state = logPeriodEnd(state, "2026-12-04")
    const view = snapshot(state, "2026-12-04")
    assert.equal(view.current?.periodEnd, "2026-12-04")
    assert.equal(view.phase, "period")
  })

  it("reports fertile and ovulation countdowns", () => {
    const state = seeded()
    const view = snapshot(state, "2026-12-07")
    assert.equal(view.cycleDay, 7)
    assert.equal(view.daysUntilFertile, 2)
    assert.equal(view.daysUntilOvulation, 7)
    assert.equal(view.daysUntilPeriod, 22)
    assert.equal(view.phase, "follicular")
  })

  it("marks a late period after the expected start", () => {
    const state = seeded()
    const view = snapshot(state, "2026-12-31")
    assert.equal(view.periodLateDays, 2)
    assert.equal(view.phase, "late")
    assert.equal(view.nextPeriod, "2026-12-29")
  })

  it("creates fertile and ovulation reminders", () => {
    const state = seeded()
    const view = snapshot(state, "2026-12-14")
    const titles = view.todayReminders.map((item) => item.title)
    assert.ok(titles.includes("Ovulation day"))
    const fertileDay = snapshot(state, "2026-12-09")
    assert.ok(
      fertileDay.todayReminders.some((item) => item.title === "Fertile window starts today"),
    )
  })

  it("does not treat logged flow as a period day", () => {
    let state = seeded()
    state = {
      ...state,
      logs: {
        "2026-12-14": {
          date: "2026-12-14",
          flow: "medium",
          symptoms: ["Cramps"],
          note: "",
        },
      },
    }
    const windows = buildWindows(state, "2026-12-14")
    assert.equal(dayKind(state, windows, "2026-12-14"), "ovulation")
  })

  it("holds notifications until the chosen hour", () => {
    const state = seeded()
    assert.equal(dueNotifications(state, "2026-12-14", 7).length, 0)
    assert.ok(dueNotifications(state, "2026-12-14", 8).length > 0)
  })
})
