import { deccanwoodBaseUrl, fetchPackageRooms } from './forestSafari'
import { getDeccanwoodToken, rejectIfUnauthorized } from '../lib/authSession'

export const PARK_ID = '101'
export const DEPARTMENT_ID = 38
export const BOOKING_TYPE = 'Website'
export const PAYMENT_TYPE = 'UPI'

function authHeaders(json = false) {
  const token = getDeccanwoodToken()
  if (!token) throw new Error('Deccanwood sign-in is required')
  const headers = {
    accept: '*/*',
    Authorization: `Bearer ${token}`,
  }
  if (json) headers['Content-Type'] = 'application/json'
  return headers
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

function statusCode(body) {
  const value = Number(body?.statusCode ?? body?.status ?? body?.Status)
  return Number.isFinite(value) && value > 0 ? value : null
}

function assertHttp(response, body, label) {
  rejectIfUnauthorized(response)
  if (!response.ok) {
    throw new Error(body?.message || `${label} failed (${response.status})`)
  }
}

function assertStatus200(body, label) {
  const code = statusCode(body)
  if (code != null && code !== 200) {
    throw new Error(body?.message || `${label} failed`)
  }
  if (code == null && body?.success === false) {
    throw new Error(body?.message || `${label} failed`)
  }
}

function listFrom(body) {
  if (Array.isArray(body)) return body
  if (Array.isArray(body?.data)) return body.data
  if (Array.isArray(body?.data?.data)) return body.data.data
  return []
}

/** GET /WebBooking/GetCalendar/365days */
export async function fetchRoomCalendar(packageId, roomId, { signal } = {}) {
  const params = new URLSearchParams({
    packageId: String(packageId),
    roomId: String(roomId),
  })
  const response = await fetch(
    `${deccanwoodBaseUrl}/WebBooking/GetCalendar/365days?${params.toString()}`,
    { headers: authHeaders(), signal },
  )
  const body = await readBody(response)
  assertHttp(response, body, 'GetCalendar')
  return listFrom(body)
}

/** GET rooms with only packageId, for guest tiers. */
export function fetchRoomsForGuestTiers(packageId, { signal } = {}) {
  return fetchPackageRooms({ packageId, withDates: false, signal })
}

export function mapCartResponse(body) {
  const nested = body?.data && !Array.isArray(body.data) ? body.data : null
  const root = nested && (Array.isArray(nested.data) || nested.grandTotal != null) ? nested : body
  const lines = Array.isArray(root?.data)
    ? root.data
    : Array.isArray(root)
      ? root
      : []
  return {
    lines,
    amount: Number(root?.amount) || 0,
    discountAmount: Number(root?.discountAmount) || 0,
    grandTotal: Number(root?.grandTotal ?? root?.amount) || 0,
  }
}

/** GET /WebBooking/GetAllCartDetails */
export async function fetchCart({ signal } = {}) {
  const response = await fetch(`${deccanwoodBaseUrl}/WebBooking/GetAllCartDetails`, {
    headers: authHeaders(),
    signal,
  })
  const body = await readBody(response)
  assertHttp(response, body, 'GetAllCartDetails')
  return mapCartResponse(body)
}

/** POST /WebBooking/AddToCart */
export async function addToCart(payload) {
  const response = await fetch(`${deccanwoodBaseUrl}/WebBooking/AddToCart`, {
    method: 'POST',
    headers: authHeaders(true),
    body: JSON.stringify({
      packageId: Number(payload.packageId) || 0,
      roomId: Number(payload.roomId) || 0,
      roomFromDate: payload.roomFromDate,
      roomToDate: payload.roomToDate,
      roomCount: Number(payload.roomCount) || 1,
      discountAmount: Number(payload.discountAmount) || 0,
      amount: Number(payload.amount) || 0,
      noOfPersons: Number(payload.noOfPersons) || 1,
    }),
  })
  const body = await readBody(response)
  assertHttp(response, body, 'AddToCart')
  assertStatus200(body, 'AddToCart')
  return body
}

/** DELETE /WebBooking/DeleteCartItem/{cartId} */
export async function deleteCartItem(cartId) {
  const response = await fetch(
    `${deccanwoodBaseUrl}/WebBooking/DeleteCartItem/${encodeURIComponent(cartId)}`,
    { method: 'DELETE', headers: authHeaders() },
  )
  const body = await readBody(response)
  assertHttp(response, body, 'DeleteCartItem')
  assertStatus200(body, 'DeleteCartItem')
  return body
}

/** DELETE /WebBooking/DeleteAllCartItems */
export async function deleteAllCartItems() {
  const response = await fetch(`${deccanwoodBaseUrl}/WebBooking/DeleteAllCartItems`, {
    method: 'DELETE',
    headers: authHeaders(),
  })
  const body = await readBody(response)
  assertHttp(response, body, 'DeleteAllCartItems')
  assertStatus200(body, 'DeleteAllCartItems')
  return body
}

/** GET /Master/GetAllCountries */
export async function fetchCountries({ signal } = {}) {
  const response = await fetch(`${deccanwoodBaseUrl}/Master/GetAllCountries`, {
    headers: authHeaders(),
    signal,
  })
  const body = await readBody(response)
  assertHttp(response, body, 'GetAllCountries')
  return listFrom(body)
}

/** GET /Master/GetAllStates?countryId= */
export async function fetchStates(countryId, { signal } = {}) {
  const params = new URLSearchParams({ countryId: String(countryId) })
  const response = await fetch(`${deccanwoodBaseUrl}/Master/GetAllStates?${params.toString()}`, {
    headers: authHeaders(),
    signal,
  })
  const body = await readBody(response)
  assertHttp(response, body, 'GetAllStates')
  return listFrom(body)
}

function paymentData(body) {
  return body?.data?.data || body?.data || body || {}
}

/** POST /v1/PaymentTransaction/IntiateTransactionforCard */
export async function initiateCardTransaction(payload) {
  const response = await fetch(
    `${deccanwoodBaseUrl}/v1/PaymentTransaction/IntiateTransactionforCard`,
    {
      method: 'POST',
      headers: authHeaders(true),
      body: JSON.stringify(payload),
    },
  )
  const body = await readBody(response)
  assertHttp(response, body, 'IntiateTransactionforCard')
  const data = paymentData(body)
  return {
    orderId: data.orderId || data.ORDERID || '',
    txnToken: data.txnToken || data.token || data.txn_token || '',
    mid: data.mid || data.MID || '',
    raw: body,
  }
}

/** POST /v1/PaymentTransaction/SaveCardPaymentTransactions */
export async function saveCardPayment(payload) {
  const response = await fetch(
    `${deccanwoodBaseUrl}/v1/PaymentTransaction/SaveCardPaymentTransactions`,
    {
      method: 'POST',
      headers: authHeaders(true),
      body: JSON.stringify({
        orderId: payload.orderId,
        responseJson: payload.responseJson,
        cardType: payload.cardType || '',
      }),
    },
  )
  const body = await readBody(response)
  assertHttp(response, body, 'SaveCardPaymentTransactions')
  return body
}

/** POST /v1/PaymentTransaction/OrderStatusCall/{orderId} */
export async function fetchOrderStatus(orderId) {
  const response = await fetch(
    `${deccanwoodBaseUrl}/v1/PaymentTransaction/OrderStatusCall/${encodeURIComponent(orderId)}`,
    { method: 'POST', headers: authHeaders() },
  )
  const body = await readBody(response)
  assertHttp(response, body, 'OrderStatusCall')
  const code = statusCode(body)
  if (code != null && code !== 200) {
    throw new Error(body?.message || 'Payment status was not confirmed')
  }
  return body
}

/** POST /WebBooking/AddNewBookingDetails */
export async function addNewBooking(payload) {
  const response = await fetch(`${deccanwoodBaseUrl}/WebBooking/AddNewBookingDetails`, {
    method: 'POST',
    headers: authHeaders(true),
    body: JSON.stringify(payload),
  })
  const body = await readBody(response)
  assertHttp(response, body, 'AddNewBookingDetails')
  assertStatus200(body, 'AddNewBookingDetails')
  return body
}

/** GET /WebBooking/ViewTicket/{orderId} */
export async function fetchTicket(orderId, { signal } = {}) {
  const response = await fetch(
    `${deccanwoodBaseUrl}/WebBooking/ViewTicket/${encodeURIComponent(orderId)}`,
    { headers: authHeaders(), signal },
  )
  const body = await readBody(response)
  assertHttp(response, body, 'ViewTicket')
  return body?.data?.data || body?.data || body
}
