/**
 * Build the Deccanwood WebView URL from trusted API identity + backend token.
 * Query user fields are hints only. The web module authenticates deccanAuth.
 *
 * Never log the returned URL: it contains the access token.
 * Never substitute example names, emails, mobiles, or tokens.
 */

import { DECCANWOOD_WEB_ORIGIN } from './deccanwoodConfig'

function appendIfPresent(params, key, value) {
  const text = value == null ? '' : String(value).trim()
  if (!text) return
  params.set(key, text)
}

export function buildDeccanwoodWebViewUrl({
  origin = DECCANWOOD_WEB_ORIGIN,
  userId,
  mobile,
  name,
  email,
  src,
  versionName,
  deccanAuth,
} = {}) {
  const token = String(deccanAuth || '').trim()
  if (!token) {
    throw new Error('Authentication token is required')
  }
  const base = String(origin || '').replace(/\/$/, '')
  if (!base) {
    throw new Error('Deccanwood web origin is required')
  }

  const url = new URL('/deccanwood-view', `${base}/`)
  appendIfPresent(url.searchParams, 'user_id', userId)
  appendIfPresent(url.searchParams, 'mobile', mobile)
  appendIfPresent(url.searchParams, 'name', name)
  appendIfPresent(url.searchParams, 'email', email)
  appendIfPresent(url.searchParams, 'src', src)
  appendIfPresent(url.searchParams, 'versionName', versionName)
  url.searchParams.set('deccanAuth', token)
  return url.toString()
}

export function maskDeccanwoodUrl(url) {
  try {
    const parsed = new URL(url)
    const token = parsed.searchParams.get('deccanAuth')
    if (token) {
      const masked =
        token.length <= 10 ? '***' : `${token.slice(0, 6)}...${token.slice(-4)}`
      parsed.searchParams.set('deccanAuth', masked)
    }
    return parsed.toString()
  } catch {
    return ''
  }
}
