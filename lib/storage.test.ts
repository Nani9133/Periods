import assert from "node:assert/strict"
import { beforeEach, describe, it } from "node:test"

import { emptyState } from "./cycle"
import { LEGACY_KEY, loadState, MIGRATED_KEY, saveState, storageKey } from "./storage"

class MemoryStorage {
  private data = new Map<string, string>()

  getItem(key: string) {
    return this.data.get(key) ?? null
  }

  setItem(key: string, value: string) {
    this.data.set(key, value)
  }

  removeItem(key: string) {
    this.data.delete(key)
  }
}

describe("per-account cycle storage", () => {
  beforeEach(() => {
    const localStorage = new MemoryStorage()
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: { localStorage },
    })
  })

  it("keeps each Google account on its own cycle log", () => {
    const asha = { ...emptyState(), setupComplete: true, displayName: "Asha" }
    saveState(asha, "user-asha")
    assert.equal(loadState("user-asha").displayName, "Asha")
    assert.equal(loadState("user-mira").setupComplete, false)
  })

  it("moves the earlier browser log onto the first account that signs in", () => {
    const legacy = { ...emptyState(), setupComplete: true, displayName: "Asha" }
    window.localStorage.setItem(LEGACY_KEY, JSON.stringify(legacy))

    assert.equal(loadState("user-asha").displayName, "Asha")
    assert.equal(window.localStorage.getItem(MIGRATED_KEY), "1")
    assert.equal(window.localStorage.getItem(storageKey("user-asha")) !== null, true)
    assert.equal(loadState("user-mira").setupComplete, false)
  })
})
