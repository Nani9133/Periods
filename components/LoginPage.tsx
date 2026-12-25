"use client"

import { useState } from "react"

import { GOOGLE_CLIENT_ID, type GoogleSession } from "@/lib/auth"

import { GoogleSignInButton } from "./GoogleSignInButton"

export function LoginPage({ onSignedIn }: { onSignedIn: (session: GoogleSession) => void }) {
  const [error, setError] = useState("")

  return (
    <main className="app-shell login-shell">
      <p className="muted" style={{ letterSpacing: "0.16em", fontSize: 12, fontWeight: 800 }}>
        PERIODS
      </p>
      <h1 style={{ fontSize: 40, lineHeight: 1.05, margin: "10px 0 8px" }}>
        Sign in to open your cycle tracker.
      </h1>
      <p className="muted">
        Use your Google account to keep this browser’s cycle log tied to you.
      </p>

      <section className="card" style={{ padding: 18, marginTop: 22, display: "grid", gap: 14 }}>
        <GoogleSignInButton
          onSignedIn={(session) => {
            setError("")
            onSignedIn(session)
          }}
          onError={setError}
        />
        {!GOOGLE_CLIENT_ID && (
          <p className="muted" style={{ margin: 0, fontSize: 13 }}>
            Google sign-in needs this site’s Google client ID before the button can open your account.
          </p>
        )}
        {error && (
          <p style={{ margin: 0, color: "var(--rose)", fontSize: 13 }}>{error}</p>
        )}
      </section>

      <p className="muted" style={{ fontSize: 12, marginTop: 16 }}>
        Cycle dates, symptoms, and notes stay in this browser. Google is used only to sign you in.
      </p>
      <p className="muted" style={{ fontSize: 12, marginTop: 8 }}>
        Periods uses the calendar method. It is an estimate, not medical advice or contraception.
      </p>
    </main>
  )
}
