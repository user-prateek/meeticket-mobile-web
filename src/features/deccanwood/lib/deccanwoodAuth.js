import { getDecodedToken } from '../api/auth'
import {
  clearDeccanwoodAuth,
  getDeccanwoodToken,
  getIncomingDeccanAuth,
  identityFromDecodedToken,
  loadDeccanwoodAuth,
  rememberIncomingDeccanAuth,
  saveDeccanwoodAuth,
} from './authSession'
import { persistUserPatch } from '../../../lib/userContext'

export const AUTH_REQUIRED_MESSAGE =
  'Authentication required. Please login through the MeeTicket mobile application to continue.'

export const AUTH_DENIED_MESSAGE = 'Access denied. The Deccanwood authentication token is invalid.'

export const AUTH_EXPIRED_MESSAGE =
  'Your Forest Safari session expired. Please login through the MeeTicket mobile application to continue.'

function decodeBase64Url(value) {
  const padded = String(value || '').replace(/-/g, '+').replace(/_/g, '/')
  const pad = padded.length % 4 === 0 ? '' : '='.repeat(4 - (padded.length % 4))
  return atob(padded + pad)
}

/** Read JWT payload without treating it as proof of authentication. */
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

export function readIncomingDeccanAuth(search = '') {
  rememberIncomingDeccanAuth(search)
  if (typeof window !== 'undefined') rememberIncomingDeccanAuth(window.location.search)
  return getIncomingDeccanAuth()
}

export function isDeccanwoodAuthenticated() {
  const session = loadDeccanwoodAuth()
  const token = String(session?.token || '').trim()
  if (!token) return false
  if (isJwtExpired(token)) return false
  const userId = session?.user?.UserId || session?.user?.userId
  return Boolean(userId)
}

function persistTrustedIdentity(profile, token) {
  const identity = identityFromDecodedToken(profile)
  saveDeccanwoodAuth({
    token,
    user: profile,
    mobile: identity.mobile,
  })
  persistUserPatch({
    userId: identity.userId,
    mobile: identity.mobile || undefined,
    name: identity.name || undefined,
    email: identity.email || undefined,
  })
  return identity
}

/**
 * Validate deccanAuth with the backend. Presence of a string is not enough.
 * @returns {Promise<{ ok: true, token: string, profile: object, identity: object } | { ok: false, reason: 'missing' | 'invalid' | 'expired', message: string }>}
 */
export async function validateDeccanwoodToken(token) {
  const value = String(token || '').trim()
  if (!value) {
    return { ok: false, reason: 'missing', message: AUTH_REQUIRED_MESSAGE }
  }
  if (isJwtExpired(value)) {
    return { ok: false, reason: 'expired', message: AUTH_EXPIRED_MESSAGE }
  }

  try {
    const profile = await getDecodedToken(value)
    const identity = persistTrustedIdentity(profile, value)
    return { ok: true, token: value, profile, identity }
  } catch (err) {
    clearDeccanwoodAuth()
    if (err?.status === 401 || isJwtExpired(value)) {
      return { ok: false, reason: 'expired', message: AUTH_EXPIRED_MESSAGE }
    }
    return { ok: false, reason: 'invalid', message: AUTH_DENIED_MESSAGE }
  }
}

/** Resolve URL token first, then the verified session token. */
export function resolveDeccanwoodAuthToken(search = '') {
  return readIncomingDeccanAuth(search) || getDeccanwoodToken()
}
