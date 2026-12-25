"use client"

import Script from "next/script"
import { useEffect, useRef, useState } from "react"

import { GOOGLE_CLIENT_ID, sessionFromCredential, type GoogleSession } from "@/lib/auth"

type GoogleAccounts = {
  accounts: {
    id: {
      initialize: (config: {
        client_id: string
        callback: (response: { credential: string }) => void
        auto_select?: boolean
        cancel_on_tap_outside?: boolean
      }) => void
      renderButton: (
        parent: HTMLElement,
        options: {
          type?: "standard" | "icon"
          theme?: "outline" | "filled_blue" | "filled_black"
          size?: "large" | "medium" | "small"
          text?: "signin_with" | "signup_with" | "continue_with" | "signin"
          shape?: "rectangular" | "pill" | "circle" | "square"
          logo_alignment?: "left" | "center"
          width?: number
        },
      ) => void
      disableAutoSelect: () => void
    }
  }
}

declare global {
  interface Window {
    google?: GoogleAccounts
  }
}

export function disableGoogleAutoSelect() {
  window.google?.accounts.id.disableAutoSelect()
}

export function GoogleSignInButton({
  onSignedIn,
  onError,
}: {
  onSignedIn: (session: GoogleSession) => void
  onError: (message: string) => void
}) {
  const host = useRef<HTMLDivElement>(null)
  const signedIn = useRef(onSignedIn)
  const failed = useRef(onError)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    signedIn.current = onSignedIn
    failed.current = onError
  }, [onSignedIn, onError])

  useEffect(() => {
    if (!ready || !GOOGLE_CLIENT_ID || !host.current || !window.google) return
    const parent = host.current
    parent.replaceChildren()
    window.google.accounts.id.initialize({
      client_id: GOOGLE_CLIENT_ID,
      auto_select: false,
      cancel_on_tap_outside: true,
      callback: (response) => {
        try {
          signedIn.current(sessionFromCredential(response.credential, GOOGLE_CLIENT_ID))
        } catch (error) {
          failed.current(error instanceof Error ? error.message : "Google sign-in could not be confirmed.")
        }
      },
    })
    window.google.accounts.id.renderButton(parent, {
      type: "standard",
      theme: "outline",
      size: "large",
      text: "signin_with",
      shape: "pill",
      logo_alignment: "left",
      width: Math.min(360, Math.max(240, parent.clientWidth || 320)),
    })
  }, [ready])

  if (!GOOGLE_CLIENT_ID) {
    return (
      <button className="google-fallback" type="button" disabled>
        Sign in with Google
      </button>
    )
  }

  return (
    <>
      <Script
        src="https://accounts.google.com/gsi/client"
        strategy="afterInteractive"
        onLoad={() => setReady(true)}
        onError={() => failed.current("Google sign-in could not load. Check your connection and try again.")}
      />
      <div ref={host} className="google-button" />
    </>
  )
}
