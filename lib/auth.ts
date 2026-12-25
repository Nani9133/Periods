export type GoogleSession = {
  sub: string
  email: string
  name: string
  picture: string
}

export const SESSION_KEY = "periods-google-session-v1"

export const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim() ?? ""

type JwtPayload = {
  iss?: unknown
  aud?: unknown
  exp?: unknown
  sub?: unknown
  email?: unknown
  email_verified?: unknown
  name?: unknown
  given_name?: unknown
  picture?: unknown
}

function decodeBase64Url(value: string): string {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (value.length % 4)) % 4)
  if (typeof atob === "function") {
    const binary = atob(padded)
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
    return new TextDecoder().decode(bytes)
  }
  return Buffer.from(padded, "base64").toString("utf8")
}

function audienceMatches(aud: unknown, clientId: string): boolean {
  if (typeof aud === "string") return aud === clientId
  return Array.isArray(aud) && aud.includes(clientId)
}

function emailIsVerified(value: unknown): boolean {
  return value === true || value === "true"
}

export function sessionFromCredential(
  credential: string,
  clientId: string,
  now = Date.now(),
): GoogleSession {
  const parts = credential.split(".")
  if (parts.length !== 3 || !parts[1]) {
    throw new Error("Google sign-in returned an unreadable credential.")
  }

  let payload: JwtPayload
  try {
    payload = JSON.parse(decodeBase64Url(parts[1])) as JwtPayload
  } catch {
    throw new Error("Google sign-in returned an unreadable credential.")
  }

  const issuerOk = payload.iss === "https://accounts.google.com" || payload.iss === "accounts.google.com"
  const expiresAt = typeof payload.exp === "number" ? payload.exp * 1000 : 0
  if (
    !issuerOk ||
    !audienceMatches(payload.aud, clientId) ||
    expiresAt < now - 60_000 ||
    typeof payload.sub !== "string" ||
    payload.sub.length === 0 ||
    typeof payload.email !== "string" ||
    !payload.email.includes("@") ||
    !emailIsVerified(payload.email_verified)
  ) {
    throw new Error("Google sign-in could not be confirmed.")
  }

  const name =
    typeof payload.name === "string" && payload.name.trim()
      ? payload.name.trim()
      : typeof payload.given_name === "string"
        ? payload.given_name.trim()
        : ""

  return {
    sub: payload.sub,
    email: payload.email,
    name: name.slice(0, 40),
    picture: typeof payload.picture === "string" ? payload.picture : "",
  }
}

export function normalizeSession(raw: unknown): GoogleSession | null {
  if (typeof raw !== "object" || raw === null) return null
  const value = raw as Record<string, unknown>
  if (typeof value.sub !== "string" || value.sub.length === 0) return null
  if (typeof value.email !== "string" || !value.email.includes("@")) return null
  return {
    sub: value.sub,
    email: value.email,
    name: typeof value.name === "string" ? value.name.slice(0, 40) : "",
    picture: typeof value.picture === "string" ? value.picture : "",
  }
}

export function loadSession(): GoogleSession | null {
  if (typeof window === "undefined") return null
  try {
    const raw = window.localStorage.getItem(SESSION_KEY)
    if (!raw) return null
    return normalizeSession(JSON.parse(raw))
  } catch {
    return null
  }
}

export function saveSession(session: GoogleSession): void {
  window.localStorage.setItem(SESSION_KEY, JSON.stringify(session))
}

export function clearSession(): void {
  window.localStorage.removeItem(SESSION_KEY)
}
