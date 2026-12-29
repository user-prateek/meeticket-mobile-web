/**
 * WebView / deep-link query params that belong in session state — not in the URL
 * after the first capture (src, app version, user profile, metro bearer token, etc.).
 */

const SESSION_QUERY_KEYS = new Set([
  'src',
  'versionname',
  'appversion',
  'user_id',
  'userid',
  'mobile',
  'phone',
  'phone_number',
  'pin',
  'pinnumber',
  'pin_number',
  'name',
  'user_name',
  'username',
  'email',
  'user_email',
  'useremail',
  'mbt',
  'metro_bearer_token',
  'metrobearertoken',
  'access_token',
  'ola_access_token',
  'token_type',
  'expires_in',
  'deccanauth',
  'deccan_auth',
  'auth2',
  'parkauth',
  'park_auth',
])

/** Kept on the URL (not stripped) — trip + `user_id` for order create without sessionStorage. */
const PRESERVE_QUERY_KEYS = new Set([
  'mode',
  'sc',
  'show_cab',
  'showcab',
  'mobile',
  'phone',
  'phone_number',
  'user_id',
  'userid',
])

export function isSessionQueryParam(key) {
  const k = String(key || '').toLowerCase()
  if (PRESERVE_QUERY_KEYS.has(k)) return false
  return SESSION_QUERY_KEYS.has(k)
}

/** Returns `?foo=bar` or empty string. */
export function stripSessionParams(search = '') {
  const raw = String(search || '')
  const params = new URLSearchParams(raw.startsWith('?') ? raw.slice(1) : raw)
  let changed = false

  for (const key of [...params.keys()]) {
    if (isSessionQueryParam(key)) {
      params.delete(key)
      changed = true
    }
  }

  if (!changed) return raw.startsWith('?') ? raw : raw ? `?${raw}` : ''

  const query = params.toString()
  return query ? `?${query}` : ''
}

/** Search string without leading `?` for react-router `navigate({ search })`. */
export function sessionStrippedSearch(search = '') {
  const stripped = stripSessionParams(search)
  return stripped.startsWith('?') ? stripped.slice(1) : stripped
}
