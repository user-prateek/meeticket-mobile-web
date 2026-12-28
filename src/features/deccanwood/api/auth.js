import { rejectIfUnauthorized } from '../lib/authSession'
import { deccanwoodBaseUrl } from './forestSafari'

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
    const joined = data.map((item) => apiMessage(item, '')).filter(Boolean).join(' ')
    return joined || fallback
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
  const headers = { accept: '*/*' }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = `Bearer ${token}`

  const response = await fetch(`${deccanwoodBaseUrl}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (token) rejectIfUnauthorized(response)
  const data = await readBody(response)
  return { httpStatus: response.status, data }
}

/**
 * GET /Authentication/GetDecodedToken
 * Requires Authorization: Bearer <AmrabadLogin token>.
 * Success body: { statusCode, message, data: { UserId, FirstName, LastName, PhoneNumber, ... } }
 */
export async function getDecodedToken(token) {
  const value = String(token || '').trim()
  if (!value) {
    throw new Error('Deccanwood authentication is required')
  }
  const { httpStatus, data } = await request('/Authentication/GetDecodedToken', { token: value })
  if (!isSuccess(httpStatus, data)) {
    const error = new Error('This Forest Safari session is invalid or expired.')
    error.status = httpStatus
    throw error
  }
  const profile = data?.data && typeof data.data === 'object' ? data.data : data
  if (!profile || typeof profile !== 'object') {
    throw new Error('Could not verify the Deccanwood session')
  }
  const userId = String(profile.UserId || profile.userId || '').trim()
  if (!userId) {
    throw new Error('Could not identify the Deccanwood user')
  }
  return profile
}
