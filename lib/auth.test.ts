import assert from "node:assert/strict"
import { describe, it } from "node:test"

import { normalizeSession, sessionFromCredential } from "./auth"

const CLIENT_ID = "periods-test.apps.googleusercontent.com"

function credential(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64url")
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url")
  return `${header}.${body}.sig`
}

function validPayload(overrides: Record<string, unknown> = {}) {
  return {
    iss: "https://accounts.google.com",
    aud: CLIENT_ID,
    exp: Math.floor(Date.now() / 1000) + 3600,
    sub: "google-user-1",
    email: "asha@example.com",
    email_verified: true,
    name: "Asha Rao",
    picture: "https://example.com/asha.png",
    ...overrides,
  }
}

describe("Google sign-in credential", () => {
  it("accepts a current Google credential for this app", () => {
    const session = sessionFromCredential(credential(validPayload()), CLIENT_ID)
    assert.deepEqual(session, {
      sub: "google-user-1",
      email: "asha@example.com",
      name: "Asha Rao",
      picture: "https://example.com/asha.png",
    })
  })

  it("rejects a credential issued for another app", () => {
    assert.throws(
      () => sessionFromCredential(credential(validPayload({ aud: "other.apps.googleusercontent.com" })), CLIENT_ID),
      /could not be confirmed/,
    )
  })

  it("rejects an expired credential", () => {
    assert.throws(
      () =>
        sessionFromCredential(
          credential(validPayload({ exp: Math.floor(Date.now() / 1000) - 3600 })),
          CLIENT_ID,
        ),
      /could not be confirmed/,
    )
  })

  it("rejects an unverified email", () => {
    assert.throws(
      () => sessionFromCredential(credential(validPayload({ email_verified: false })), CLIENT_ID),
      /could not be confirmed/,
    )
  })
})

describe("saved Google session", () => {
  it("keeps a complete session and drops an incomplete one", () => {
    assert.deepEqual(
      normalizeSession({
        sub: "google-user-1",
        email: "asha@example.com",
        name: "Asha",
        picture: "",
      }),
      {
        sub: "google-user-1",
        email: "asha@example.com",
        name: "Asha",
        picture: "",
      },
    )
    assert.equal(normalizeSession({ email: "asha@example.com" }), null)
  })
})
