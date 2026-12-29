const AUTH_KEY = 'nc:park-auth:v1'

export const PARK_SESSION_EXPIRED_EVENT = 'nature-camps:session-expired'

/** Survives URL stripping and React Strict Mode remounts. Not persisted until used. */
let incomingParkAuth = ''

function firstParam(params, keys) {
  for (const key of keys) {
    const value = params.get(key)
    if (value != null && String(value).trim() !== '') return String(value).trim()
  }
  return ''
}

function decodeBase64Url(value) {
  const padded = String(value || '').replace(/-/g, '+').replace(/_/g, '/')
  const pad = padded.length % 4 === 0 ? '' : '='.repeat(4 - (padded.length % 4))
  return atob(padded + pad)
}

export function readJwtPayload(token) {
  const parts = String(token || '').trim().split('.')
  if (parts.length !== 3) return null
  try {
    const payload = JSON.parse(decodeBase64Url(parts[1]))
    return payload && typeof payload === 'object' ? payload : null
  } catch {
    return null
  }
}

export function isJwtExpired(token, now = Date.now()) {
  const payload = readJwtPayload(token)
  const exp = Number(payload?.exp)
  if (!Number.isFinite(exp) || exp <= 0) return false
  return exp * 1000 <= now
}

/** Park APIs use the native `auth2` token. Deccanwood `deccanAuth` is ignored here. */
export function readParkAuthFromSearch(search = '') {
  const raw = String(search || '')
  const params = new URLSearchParams(raw.startsWith('?') ? raw.slice(1) : raw)
  return firstParam(params, ['auth2', 'Auth2', 'parkAuth', 'park_auth'])
}

export function rememberIncomingParkAuth(search = '') {
  const token = readParkAuthFromSearch(search)
  if (token) incomingParkAuth = token
  return incomingParkAuth
}

export function getIncomingParkAuth() {
  if (!incomingParkAuth && typeof window !== 'undefined') {
    rememberIncomingParkAuth(window.location.search)
  }
  return incomingParkAuth
}

export function clearIncomingParkAuth() {
  incomingParkAuth = ''
}

if (typeof window !== 'undefined') {
  rememberIncomingParkAuth(window.location.search)
}

export function loadParkAuth() {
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

export function saveParkAuth(session) {
  if (typeof sessionStorage === 'undefined') return session
  const next = {
    token: String(session?.token || ''),
    user: session?.user ?? null,
    userId: String(session?.userId || ''),
    mobile: String(session?.mobile || ''),
  }
  sessionStorage.setItem(AUTH_KEY, JSON.stringify(next))
  return next
}

export function getParkAuthToken() {
  return loadParkAuth()?.token || getIncomingParkAuth() || ''
}

export function clearParkAuth() {
  if (typeof sessionStorage === 'undefined') return
  sessionStorage.removeItem(AUTH_KEY)
}

export function expireParkSession() {
  const hadToken = Boolean(loadParkAuth()?.token || incomingParkAuth)
  clearParkAuth()
  clearIncomingParkAuth()
  if (!hadToken) return
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(PARK_SESSION_EXPIRED_EVENT))
  }
}

export function resolveParkAuthToken(search = '') {
  return readParkAuthFromSearch(search) || getIncomingParkAuth() || loadParkAuth()?.token || ''
}

export function identityFromParkProfile(profile) {
  const user = profile && typeof profile === 'object' ? profile : {}
  const payload = user
  return {
    userId: String(
      payload.UserId || payload.userId || payload.sub || payload.uid || '',
    ).trim(),
    mobile: String(payload.PhoneNumber || payload.phoneNumber || payload.mobile || payload.sub || '')
      .replace(/\D/g, '')
      .slice(-10),
    name: [payload.FirstName || payload.firstName, payload.LastName || payload.lastName]
      .filter(Boolean)
      .join(' ')
      .trim(),
  }
}
