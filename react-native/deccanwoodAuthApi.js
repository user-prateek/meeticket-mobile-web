/**
 * Deccanwood authentication APIs for the React Native app.
 * Login and registration must not be called from the WebView module.
 *
 * Never log PIN, OTP, or tokens.
 */

import { DECCANWOOD_API_BASE_URL } from './deccanwoodConfig'

function bodyStatus(data) {
  const value = Number(data?.status ?? data?.Status ?? data?.statusCode)
  return Number.isFinite(value) && value > 0 ? value : null
}

function flattenErrors(errors) {
  if (!errors || typeof errors !== 'object') return ''
  return Object.values(errors)
    .flat()
    .map((item) => String(item || '').trim())
    .filter(Boolean)
    .join(' ')
}

export function apiMessage(data, fallback = '') {
  if (data == null || data === '') return fallback
  if (typeof data === 'string') return data.trim() || fallback
  if (Array.isArray(data)) {
    return data.map((item) => apiMessage(item, '')).filter(Boolean).join(' ') || fallback
  }
  if (typeof data === 'object') {
    const fromErrors = flattenErrors(data.errors)
    if (fromErrors) return fromErrors
    const direct = [data.message, data.Message, data.error, data.title, data.detail]
      .map((item) => (item == null ? '' : apiMessage(item, '')))
      .filter(Boolean)
    if (direct.length) return direct.join(' ')
  }
  return fallback
}

function isSuccess(httpStatus, data) {
  const body = bodyStatus(data)
  if (body != null) return body >= 200 && body < 300
  return httpStatus >= 200 && httpStatus < 300
}

function extractToken(data) {
  if (!data || typeof data !== 'object') return ''
  const candidates = [data.token, data.accessToken, data.access_token, data.data?.token]
  for (const candidate of candidates) {
    const value = String(candidate || '').trim()
    if (value.length > 20) return value
  }
  return ''
}

async function readBody(response) {
  const text = await response.text()
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return { message: text }
  }
}

async function request(path, { method = 'GET', body, token } = {}) {
  const headers = { Accept: '*/*' }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = `Bearer ${token}`

  const response = await fetch(`${DECCANWOOD_API_BASE_URL}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const data = await readBody(response)
  return { httpStatus: response.status, data }
}

function isUnregistered(httpStatus, data) {
  const status = bodyStatus(data) ?? httpStatus
  if (status === 201 || status === 404) return true
  return /no user found|not register|not found/i.test(apiMessage(data, ''))
}

/**
 * POST /Authorization/AmrabadLogin
 * Success: HTTP 200 { token }
 * Unregistered: HTTP 201 { status: 201, message: "No User found" }
 */
export async function amrabadLogin({ mobileNumber, pinNumber }) {
  const { httpStatus, data } = await request('/Authorization/AmrabadLogin', {
    method: 'POST',
    body: {
      mobileNumber: String(mobileNumber || ''),
      pinNumber: String(pinNumber || ''),
    },
  })
  const token = extractToken(data)
  if (token && isSuccess(httpStatus, data) && httpStatus !== 201) {
    return { ok: true, token, data }
  }
  if (isUnregistered(httpStatus, data)) {
    return {
      ok: false,
      unregistered: true,
      message: apiMessage(data, 'No User found'),
      data,
    }
  }
  return {
    ok: false,
    unregistered: false,
    message: apiMessage(data, 'Login failed'),
    data,
  }
}

/**
 * GET /Authentication/GetDecodedToken
 * Header: Authorization: Bearer <token>
 * No request body.
 * Success: { statusCode, message, data: { UserId, FirstName, LastName, PhoneNumber, RoleId, sub } }
 */
export async function getDecodedToken(token) {
  const value = String(token || '').trim()
  if (!value) throw new Error('Authentication token is required')
  const { httpStatus, data } = await request('/Authentication/GetDecodedToken', { token: value })
  if (!isSuccess(httpStatus, data)) {
    throw new Error(apiMessage(data, 'Could not read the Deccanwood profile'))
  }
  const profile = data?.data && typeof data.data === 'object' ? data.data : data
  const userId = String(profile?.UserId || profile?.userId || '').trim()
  if (!userId) throw new Error('Could not identify the Deccanwood user')
  return profile
}

/** POST /Authorization/RegisterOTP  body: { mobileNumber } */
export async function registerOtp(mobileNumber) {
  const { httpStatus, data } = await request('/Authorization/RegisterOTP', {
    method: 'POST',
    body: { mobileNumber: String(mobileNumber || '') },
  })
  if (!isSuccess(httpStatus, data)) {
    return { ok: false, message: apiMessage(data, 'Could not send OTP'), data }
  }
  return { ok: true, message: apiMessage(data, 'OTP sent'), data }
}

/**
 * POST /Authorization/ValidateRegisterOTP
 * Success example: { message, status: 200, userId }
 * This response does not include an auth token. Call AmrabadLogin next.
 */
export async function validateRegisterOtp(payload) {
  const { httpStatus, data } = await request('/Authorization/ValidateRegisterOTP', {
    method: 'POST',
    body: {
      mobileNumber: String(payload.mobileNumber || ''),
      firstName: String(payload.firstName || '').trim(),
      lastName: String(payload.lastName || '').trim(),
      pinNumber: String(payload.pinNumber || ''),
      confirmPin: String(payload.confirmPin || ''),
      otp: String(payload.otp || '').trim(),
    },
  })
  if (!isSuccess(httpStatus, data)) {
    return { ok: false, message: apiMessage(data, 'OTP could not be verified'), data }
  }
  return {
    ok: true,
    message: apiMessage(data, 'Account created'),
    userId: String(data?.userId || data?.UserId || ''),
    data,
  }
}

export function identityFromDecodedToken(decoded) {
  const user = decoded && typeof decoded === 'object' ? decoded : {}
  const firstName = String(user.FirstName || user.firstName || '').trim()
  const lastName = String(user.LastName || user.lastName || '').trim()
  return {
    userId: String(user.UserId || user.userId || '').trim(),
    mobile: String(user.PhoneNumber || user.phoneNumber || user.sub || '')
      .replace(/\D/g, '')
      .slice(-10),
    name: [firstName, lastName].filter(Boolean).join(' '),
    email: String(user.Email || user.email || user.EmailId || user.emailId || '').trim(),
    firstName,
    lastName,
  }
}
