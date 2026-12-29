import { parkApiBaseUrl } from '../../../api/config'
import {
  expireParkSession,
  getParkAuthToken,
  identityFromParkProfile,
  isJwtExpired,
  loadParkAuth,
  resolveParkAuthToken,
  saveParkAuth,
} from '../lib/parkAuthSession'

const PARK_FALLBACK_BASE = 'https://meeticket.telangana.gov.in/parkapiv2/api'

export const natureCampApiBaseUrl = String(parkApiBaseUrl || PARK_FALLBACK_BASE)
  .trim()
  .replace(/\/$/, '')

export const PARK_PAYMENT_TYPE = 'UPI'
export const PARK_APK_VERSION = '5.5'
export const PARK_MOBILE_MODEL = 'msite'

function bodyStatus(data) {
  const value = Number(data?.status ?? data?.Status ?? data?.statusCode ?? data?.StatusCode)
  return Number.isFinite(value) ? value : null
}

export function apiMessage(data, fallback = '') {
  if (data == null || data === '') return fallback
  if (typeof data === 'string') return data.trim() || fallback
  if (Array.isArray(data)) {
    return data.map((item) => apiMessage(item, '')).filter(Boolean).join(' ') || fallback
  }
  if (typeof data === 'object') {
    const direct = [data.message, data.Message, data.error, data.title, data.detail]
      .map((item) => (item == null ? '' : apiMessage(item, '')))
      .filter(Boolean)
    if (direct.length) return direct.join(' ')
  }
  return fallback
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

function authHeaders(json = false) {
  const token = getParkAuthToken()
  if (!token) throw new Error('Park authentication is required')
  const headers = {
    accept: '*/*',
    Authorization: `Bearer ${token}`,
  }
  if (json) headers['Content-Type'] = 'application/json'
  return headers
}

function rejectIfUnauthorized(response) {
  if (!response || response.status !== 401) return
  expireParkSession()
  const error = new Error('Park session expired')
  error.status = 401
  throw error
}

/**
 * The park API fails with 500 (and no CORS headers) when one session sends
 * overlapping requests, so every park call runs one at a time.
 */
let parkQueue = Promise.resolve()

function enqueue(task) {
  const run = parkQueue.then(task, task)
  parkQueue = run.catch(() => undefined)
  return run
}

function abortError() {
  return new DOMException('Aborted', 'AbortError')
}

/** Lets a caller stop waiting without cutting off a request the server is still handling. */
function withSignal(promise, signal) {
  if (!signal) return promise
  if (signal.aborted) {
    promise.catch(() => undefined)
    return Promise.reject(abortError())
  }
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(abortError())
    signal.addEventListener('abort', onAbort, { once: true })
    promise.then(
      (value) => {
        signal.removeEventListener('abort', onAbort)
        resolve(value)
      },
      (error) => {
        signal.removeEventListener('abort', onAbort)
        reject(error)
      },
    )
  })
}

const GET_ATTEMPTS = 3

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function send(path, { method = 'GET', body, headers }) {
  const attempts = method === 'GET' ? GET_ATTEMPTS : 1
  for (let attempt = 1; ; attempt += 1) {
    try {
      const response = await fetch(`${natureCampApiBaseUrl}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      })
      const data = await readBody(response)
      if (response.status >= 500 && attempt < attempts) {
        await wait(400 * attempt)
        continue
      }
      return { response, data }
    } catch (err) {
      if (attempt >= attempts) {
        const error = new Error('Could not reach the park service. Please try again.')
        error.cause = err
        throw error
      }
      await wait(400 * attempt)
    }
  }
}

const inflightGets = new Map()

function request(path, { method = 'GET', body, signal, auth = true } = {}) {
  if (!natureCampApiBaseUrl) return Promise.reject(new Error('Park API is not configured'))
  let headers
  try {
    headers = auth ? authHeaders(body !== undefined) : { accept: '*/*' }
  } catch (err) {
    return Promise.reject(err)
  }

  const execute = () =>
    enqueue(async () => {
      const { response, data } = await send(path, { method, body, headers })
      if (auth) rejectIfUnauthorized(response)
      return { httpStatus: response.status, data }
    })

  if (method !== 'GET') return withSignal(execute(), signal)

  const key = `${headers.Authorization || ''}|${path}`
  let pending = inflightGets.get(key)
  if (!pending) {
    pending = execute().finally(() => inflightGets.delete(key))
    inflightGets.set(key, pending)
  }
  return withSignal(pending, signal)
}

function unwrapData(payload) {
  if (payload?.data?.data != null) return payload.data.data
  if (payload?.data != null) return payload.data
  return payload
}

function asList(payload) {
  const data = unwrapData(payload)
  if (Array.isArray(data)) return data
  if (Array.isArray(payload)) return payload
  if (Array.isArray(data?.items)) return data.items
  if (Array.isArray(data?.natureCamps)) return data.natureCamps
  if (Array.isArray(data?.parks)) return data.parks
  return []
}

export async function getParkDecodedToken(token, { signal } = {}) {
  const value = String(token || '').trim()
  if (!value) throw new Error('Park authentication is required')
  const { response, data } = await withSignal(
    enqueue(() =>
      send('/Authentication/GetDecodedToken', {
        headers: {
          accept: '*/*',
          Authorization: `Bearer ${value}`,
        },
      }),
    ),
    signal,
  )
  if (!response.ok) {
    const error = new Error(apiMessage(data, 'Park session is invalid or expired'))
    error.status = response.status
    throw error
  }
  const profile = data?.data && typeof data.data === 'object' ? data.data : data
  if (!profile || typeof profile !== 'object') {
    throw new Error('Could not verify the park session')
  }
  return profile
}

const inflightValidations = new Map()

export function validateParkAuthToken(token, { signal } = {}) {
  const value = String(token || '').trim()
  let pending = inflightValidations.get(value)
  if (!pending) {
    pending = runParkAuthValidation(value).finally(() => inflightValidations.delete(value))
    inflightValidations.set(value, pending)
  }
  return withSignal(pending, signal)
}

async function runParkAuthValidation(value) {
  if (!value) return { ok: false, reason: 'missing', message: 'Park authentication is required.' }
  if (isJwtExpired(value)) {
    return { ok: false, reason: 'expired', message: 'Park session expired. Please reopen from the MeeTicket app.' }
  }
  try {
    const profile = await getParkDecodedToken(value)
    const identity = identityFromParkProfile(profile)
    saveParkAuth({
      token: value,
      user: profile,
      userId: identity.userId,
      mobile: identity.mobile,
    })
    return { ok: true, token: value, profile, identity }
  } catch (err) {
    if (err?.name === 'AbortError') throw err
    // Some park tokens may still authorize listing even if decode shape differs.
    if (err?.status && err.status !== 401 && err.status !== 403) {
      saveParkAuth({ token: value, user: null, userId: '', mobile: '' })
      return { ok: true, token: value, profile: null, identity: { userId: '', mobile: '', name: '' } }
    }
    return {
      ok: false,
      reason: err?.status === 401 || isJwtExpired(value) ? 'expired' : 'invalid',
      message: err?.message || 'Park authentication failed.',
    }
  }
}

export async function ensureParkAuth({ signal } = {}) {
  const existing = loadParkAuth()
  const token = resolveParkAuthToken()
  if (existing?.token && existing.token === token && !isJwtExpired(existing.token)) {
    return existing
  }
  const result = await validateParkAuthToken(token, { signal })
  if (!result.ok) {
    const error = new Error(result.message)
    error.reason = result.reason
    throw error
  }
  return loadParkAuth()
}

export function resolveParkCustomerId() {
  const session = loadParkAuth()
  if (session?.userId) return session.userId
  const identity = identityFromParkProfile(session?.user)
  if (identity.userId) return identity.userId
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search)
    const fromUrl = String(params.get('user_id') || params.get('userId') || '').trim()
    if (fromUrl) return fromUrl
  }
  return ''
}

export function resolveParkMobile() {
  const session = loadParkAuth()
  if (session?.mobile) return session.mobile
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search)
    return String(params.get('mobile') || '').replace(/\D/g, '').slice(-10)
  }
  return ''
}

export async function fetchNatureCamps({ signal } = {}) {
  await ensureParkAuth({ signal })
  const { httpStatus, data } = await request('/Master/GetAllNatureCamps', { signal })
  if (httpStatus < 200 || httpStatus >= 300) {
    throw new Error(apiMessage(data, `Could not load nature camps (${httpStatus})`))
  }
  return asList(data)
}

export async function fetchParkDetails(parkId, { signal } = {}) {
  const id = String(parkId || '').trim()
  if (!id) throw new Error('parkId is required')
  await ensureParkAuth({ signal })
  const { httpStatus, data } = await request(
    `/Transaction/GetAllParkDetails/${encodeURIComponent(id)}`,
    { signal },
  )
  if (httpStatus < 200 || httpStatus >= 300) {
    throw new Error(apiMessage(data, `Could not load park details (${httpStatus})`))
  }
  const detail = unwrapData(data)
  return detail && typeof detail === 'object' ? detail : {}
}

export async function fetchParkHolidays(parkId, { signal } = {}) {
  const id = String(parkId || '').trim()
  if (!id) throw new Error('parkId is required')
  await ensureParkAuth({ signal })
  const { httpStatus, data } = await request(
    `/Master/MyEntityHolidayList/${encodeURIComponent(id)}`,
    { signal },
  )
  if (httpStatus < 200 || httpStatus >= 300) {
    throw new Error(apiMessage(data, `Could not load park holidays (${httpStatus})`))
  }
  const detail = unwrapData(data)
  return detail && typeof detail === 'object' ? detail : {}
}

function paymentData(payload) {
  const nested = payload?.data?.data ?? payload?.data ?? payload
  return nested && typeof nested === 'object' ? nested : {}
}

export function parseParkPaymentSession(payload) {
  const data = paymentData(payload)
  const checkoutJsUrl = String(data.checkoutJsUrl || data.checkoutJSUrl || '').trim()
  const mid =
    String(data.mid || data.MID || '').trim() ||
    /\/merchants\/([^/.]+)\.js/.exec(checkoutJsUrl)?.[1] ||
    ''
  return {
    orderId: String(data.orderId || data.OrderId || data.ORDERID || data.order_id || '').trim(),
    txnToken: String(data.txnToken || data.TxnToken || data.txn_token || data.token || '').trim(),
    mid,
    redirectUrl: String(data.redirectUrl || data.RedirectUrl || data.upiLink || '').trim(),
  }
}

export function parseParkOrderStatus(payload) {
  const data = paymentData(payload)
  const info = data.resultInfo || data.body?.resultInfo || {}
  const resultStatus = String(data.resultStatus || data.STATUS || info.resultStatus || '')
    .trim()
    .toUpperCase()
  return {
    resultStatus,
    resultMessage: String(data.resultMsg || data.resultMessage || data.RESPMSG || info.resultMsg || '').trim(),
    isSuccess: resultStatus === 'TXN_SUCCESS',
    isFailure: resultStatus === 'TXN_FAILURE' || resultStatus === 'FAILED',
  }
}

/** AddBookingDetails returns the new booking id directly in `data`. */
export function parseParkBookingId(payload) {
  const data = payload?.data ?? payload
  if (typeof data === 'string' || typeof data === 'number') return String(data).trim()
  if (typeof data?.data === 'string' || typeof data?.data === 'number') return String(data.data).trim()
  const nested = paymentData(payload)
  return String(nested.bookingId || nested.BookingId || nested.id || '').trim()
}

export async function initiateParkPayment(payload, { signal } = {}) {
  await ensureParkAuth({ signal })
  const { httpStatus, data } = await request('/v3/PaymentTransaction/Transaction', {
    method: 'POST',
    body: payload,
    signal,
  })
  return { httpStatus, data, bodyStatus: bodyStatus(data) }
}

export async function fetchParkOrderStatus(orderId, { signal } = {}) {
  const id = String(orderId || '').trim()
  if (!id) throw new Error('orderId is required')
  await ensureParkAuth({ signal })
  const qs = new URLSearchParams({
    Apkverion: PARK_APK_VERSION,
    MobileModelNumber: PARK_MOBILE_MODEL,
  })
  const { httpStatus, data } = await request(
    `/v3/PaymentTransaction/OrderStatusCall/${encodeURIComponent(id)}?${qs.toString()}`,
    { method: 'POST', signal },
  )
  return { httpStatus, data, bodyStatus: bodyStatus(data) }
}

export async function addParkBookingDetails(payload, { signal } = {}) {
  await ensureParkAuth({ signal })
  const { httpStatus, data } = await request('/Transaction/AddBookingDetails', {
    method: 'POST',
    body: payload,
    signal,
  })
  return { httpStatus, data, bodyStatus: bodyStatus(data) }
}

export async function addParkBookingFailure(payload, { signal } = {}) {
  await ensureParkAuth({ signal })
  const { httpStatus, data } = await request('/v3/Transaction/AddBookingDetailsForFailure', {
    method: 'POST',
    body: payload,
    signal,
  })
  return { httpStatus, data, bodyStatus: bodyStatus(data) }
}

export async function fetchParkBookingDetails(bookingId, { signal } = {}) {
  const id = String(bookingId || '').trim()
  if (!id) throw new Error('bookingId is required')
  await ensureParkAuth({ signal })
  const { httpStatus, data } = await request(
    `/Transaction/GetBookingDetailsByBookingId/${encodeURIComponent(id)}`,
    { signal },
  )
  if (httpStatus < 200 || httpStatus >= 300) {
    throw new Error(apiMessage(data, `Could not load ticket (${httpStatus})`))
  }
  const detail = unwrapData(data)
  return detail && typeof detail === 'object' ? detail : {}
}
