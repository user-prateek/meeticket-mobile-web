const USER_KEY = 'mt:user:v1'

/** In-memory only — never written to sessionStorage. */
let entryUserId = ''

function firstParam(params, keys) {
  for (const key of keys) {
    const value = params.get(key)
    if (value != null && value !== '') return value
  }
  return null
}

function rememberEntryUserId(value) {
  const id = String(value || '').trim()
  if (id) entryUserId = id
  return entryUserId
}

/** Last `user_id` seen on an entry URL (SPA lifetime). */
export function getEntryUserId() {
  return entryUserId
}

/**
 * User fields from WebView / deep-link query params:
 *   user_id, mobile, name, email, mbt (metro bearer token)
 * PIN is never read from the URL or stored.
 */
export function parseUserQuery(source) {
  const params =
    source instanceof URLSearchParams
      ? source
      : new URLSearchParams(
          String(source || '').startsWith('?') ? String(source).slice(1) : String(source || ''),
        )

  const partial = {}
  const userId = firstParam(params, ['user_id', 'userId'])
  const mobile = firstParam(params, ['mobile', 'phone', 'phone_number'])
  const name = firstParam(params, ['name', 'user_name', 'userName'])
  const email = firstParam(params, ['email', 'user_email', 'userEmail'])
  const metroBearerToken = firstParam(params, ['mbt', 'metro_bearer_token', 'metroBearerToken'])
  const olaAccessToken = firstParam(params, ['ola_access_token', 'access_token'])

  if (userId) partial.userId = userId
  if (mobile) partial.mobile = mobile
  if (name) partial.name = name
  if (email) partial.email = email
  if (metroBearerToken) partial.metroBearerToken = metroBearerToken
  if (olaAccessToken) partial.olaAccessToken = olaAccessToken

  return Object.keys(partial).length ? partial : null
}

function omitUserId(profile) {
  if (!profile || typeof profile !== 'object') return profile
  const { userId: _drop, ...rest } = profile
  return rest
}

function withoutPin(user) {
  if (!user || typeof user !== 'object') return user
  if (!('pin' in user) && !('pinNumber' in user) && !('pin_number' in user)) return user
  const next = { ...user }
  delete next.pin
  delete next.pinNumber
  delete next.pin_number
  return next
}

function sanitizeStoredUser(profile) {
  return withoutPin(omitUserId(profile))
}

function writeUserContext(profile) {
  if (typeof sessionStorage === 'undefined') return profile
  const safe = sanitizeStoredUser(profile) || {}
  sessionStorage.setItem(USER_KEY, JSON.stringify(safe))
  return safe
}

/** @returns {{ mobile?: string, name?: string, email?: string, metroBearerToken?: string } | null} */
export function loadUserContext() {
  if (typeof sessionStorage === 'undefined') return null
  try {
    const raw = sessionStorage.getItem(USER_KEY)
    if (!raw) return null
    const parsed = sanitizeStoredUser(JSON.parse(raw))
    if (parsed && raw !== JSON.stringify(parsed)) {
      sessionStorage.setItem(USER_KEY, JSON.stringify(parsed))
    }
    return parsed
  } catch {
    return null
  }
}

/**
 * Merge URL user fields into sessionStorage (keeps existing values when omitted).
 * `user_id` is remembered in memory only — not written to sessionStorage.
 */
export function captureUserFromSearch(search = '') {
  if (typeof sessionStorage === 'undefined') return null
  const parsed = parseUserQuery(search)
  if (parsed?.userId) rememberEntryUserId(parsed.userId)
  if (!parsed) return loadUserContext()

  const prev = loadUserContext() || {}
  const { userId: _fromUrl, ...restParsed } = parsed
  return writeUserContext({ ...prev, ...restParsed })
}

export function getUserContext() {
  return loadUserContext()
}

/**
 * Resolve user id for API calls.
 * Priority: explicit → live URL → in-memory entry cache → `VITE_ORDER_USER_ID` (temporary).
 */
export function resolveEntryUserId(explicit) {
  const fromArg = String(explicit ?? '').trim()
  if (fromArg) return fromArg

  if (typeof window !== 'undefined') {
    const fromUrl = String(parseUserQuery(window.location.search)?.userId || '').trim()
    if (fromUrl) {
      rememberEntryUserId(fromUrl)
      return fromUrl
    }
  }

  const fromMemory = String(entryUserId || '').trim()
  if (fromMemory) return fromMemory

  return String(import.meta.env.VITE_ORDER_USER_ID || '').trim()
}

/**
 * Ensure `user_id` is on the search string when we have it in memory.
 * Returns search without leading `?` (for react-router `navigate({ search })`).
 */
export function searchWithEntryUserId(search = '') {
  const raw = String(search || '')
  const params = new URLSearchParams(raw.startsWith('?') ? raw.slice(1) : raw)
  const id = String(entryUserId || parseUserQuery(params)?.userId || '').trim()
  if (id) {
    rememberEntryUserId(id)
    if (!firstParam(params, ['user_id', 'userId'])) {
      params.set('user_id', id)
    }
  }
  return params.toString()
}

/** Merge fields into the session user profile (same storage as userAtom). Never stores userId or PIN. */
export function persistUserPatch(patch = {}) {
  if (typeof sessionStorage === 'undefined') return loadUserContext()
  if (patch.userId != null) rememberEntryUserId(patch.userId)
  const prev = loadUserContext() || {}
  const next = { ...withoutPin(prev) }
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined || key === 'userId') continue
    if (key === 'pin' || key === 'pinNumber' || key === 'pin_number') continue
    next[key] = value
  }
  return writeUserContext(next)
}
