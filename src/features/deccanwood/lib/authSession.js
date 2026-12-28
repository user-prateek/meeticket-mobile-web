import { notifySessionExpired } from './nativeBridge'

const AUTH_KEY = 'dw:auth:v1'

export const SESSION_EXPIRED_EVENT = 'deccanwood:session-expired'

/** Survives URL stripping and React Strict Mode remounts. Not persisted until verified. */
let incomingDeccanAuth = ''

function firstParam(params, keys) {
  for (const key of keys) {
    const value = params.get(key)
    if (value != null && String(value).trim() !== '') return String(value).trim()
  }
  return ''
}

/** Read deccanAuth from a query string. Query user fields are ignored here. */
export function readDeccanAuthFromSearch(search = '') {
  const raw = String(search || '')
  const params = new URLSearchParams(raw.startsWith('?') ? raw.slice(1) : raw)
  return firstParam(params, ['deccanAuth', 'deccanauth', 'deccan_auth'])
}

/** Keep the URL token in memory before App strips session query params. */
export function rememberIncomingDeccanAuth(search = '') {
  const token = readDeccanAuthFromSearch(search)
  if (token) incomingDeccanAuth = token
  return incomingDeccanAuth
}

export function getIncomingDeccanAuth() {
  if (!incomingDeccanAuth && typeof window !== 'undefined') {
    rememberIncomingDeccanAuth(window.location.search)
  }
  return incomingDeccanAuth
}

export function clearIncomingDeccanAuth() {
  incomingDeccanAuth = ''
}

if (typeof window !== 'undefined') {
  rememberIncomingDeccanAuth(window.location.search)
}

export function identityFromDecodedToken(decoded) {
  const user = decoded && typeof decoded === 'object' ? decoded : {}
  const firstName = String(user.FirstName || user.firstName || '').trim()
  const lastName = String(user.LastName || user.lastName || '').trim()
  const name = [firstName, lastName].filter(Boolean).join(' ')
  const mobile = String(user.PhoneNumber || user.phoneNumber || user.sub || '')
    .replace(/\D/g, '')
    .slice(-10)
  return {
    userId: String(user.UserId || user.userId || '').trim(),
    mobile,
    name,
    email: String(user.Email || user.email || user.EmailId || user.emailId || '').trim(),
    firstName,
    lastName,
  }
}

/** @returns {{ token: string, user: object | null, mobile: string } | null} */
export function loadDeccanwoodAuth() {
  if (typeof sessionStorage === 'undefined') return null
  try {
    const raw = sessionStorage.getItem(AUTH_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed?.token) return null
    return parsed
  } catch {
    return null
  }
}

export function saveDeccanwoodAuth(session) {
  if (typeof sessionStorage === 'undefined') return session
  const next = {
    token: String(session?.token || ''),
    user: session?.user ?? null,
    mobile: String(session?.mobile || ''),
  }
  sessionStorage.setItem(AUTH_KEY, JSON.stringify(next))
  return next
}

export function getDeccanwoodToken() {
  return loadDeccanwoodAuth()?.token || ''
}

export function clearDeccanwoodAuth() {
  if (typeof sessionStorage === 'undefined') return
  sessionStorage.removeItem(AUTH_KEY)
}

/** Clear the Deccanwood session and tell the WebView host. */
export function expireDeccanwoodSession() {
  const hadToken = Boolean(getDeccanwoodToken())
  clearDeccanwoodAuth()
  if (!hadToken) return
  notifySessionExpired()
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT))
  }
}

/** Throw after clearing the session when the API returns 401. */
export function rejectIfUnauthorized(response) {
  if (!response || response.status !== 401) return
  expireDeccanwoodSession()
  const error = new Error('Deccanwood session expired')
  error.status = 401
  throw error
}
