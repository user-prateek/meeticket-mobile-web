import { exhibitionTicketPrice, ordersApiKey, urls } from './config'
import { GetRequest, PostRequest } from './client'
import {
  getOrderId,
  isPgPaymentFailed,
  normalizePgInitiateResponse,
  normalizePgStatusResponse,
} from './orders'
import { dedupeInFlight } from '../lib/dedupeRequest'
import { openGoogleDirections } from '../lib/mapGuide'
import { resolveEntryUserId } from '../lib/userContext'
import { toExhibitionApiError } from './exhibitionOtp'

const STORE_KEY = 'mt:exhibition:bookings'
export const EXHIBITION_MAX_TICKETS = 10

/** Static event info shown on the booking + ticket screens. */
export const EXHIBITION = {
  name: '86th All India Industrial Exhibition 2027',
  shortName: 'Exhibition Ticket',
  venue: 'Exhibition Grounds, Nampally',
  area: 'Nampally',
  address: 'Mukarram Jahi Rd, Hyderabad 500001',
  gst: '36AAATE1345E1Z6',
  /** Destination for Map Direction — Google Maps route from user location. */
  lat: 17.3869,
  lng: 78.4701,
  notes: [
    'Exhibition open daily from 4:00 PM to 10:30 PM.',
    'Ticket valid for current day entry only.',
    'Entry subject to security clearance.',
  ],
  ticketPrice: exhibitionTicketPrice,
}

export function exhibitionTotals({ tickets = 0 } = {}) {
  const n = Math.max(0, Number(tickets) || 0)
  return { tickets: n, amount: n * EXHIBITION.ticketPrice }
}

/** Ticket count for a stored booking (older bookings stored adults + children). */
export function bookingTicketCount(booking) {
  if (!booking) return 0
  const n = Number(booking.tickets)
  if (Number.isFinite(n) && n > 0) return n
  return (Number(booking.adults) || 0) + (Number(booking.children) || 0)
}

export function ticketsLabel(count) {
  return `${count} Ticket${count === 1 ? '' : 's'}`
}

export function formatInr(amount) {
  return `₹${Number(amount || 0).toLocaleString('en-IN')}`
}

/**
 * `booked_at` like "2026-12-08 11:46:40" or ISO → "08-12-2026" for “Valid for …”.
 */
export function formatExhibitionValidDate(bookedAt) {
  const raw = String(bookedAt || '').trim()
  if (!raw) return ''
  const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (m) return `${m[3]}-${m[2]}-${m[1]}`
  const d = new Date(raw)
  if (Number.isNaN(d.getTime())) return ''
  const dd = String(d.getDate()).padStart(2, '0')
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const yyyy = d.getFullYear()
  return `${dd}-${mm}-${yyyy}`
}

function readMapCoord(value) {
  if (value == null || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

function originPoint(lat, lng, label) {
  const la = readMapCoord(lat)
  const lo = readMapCoord(lng)
  if (la == null || lo == null) return null
  if (la < -90 || la > 90 || lo < -180 || lo > 180) return null
  return { lat: la, lng: lo, label: String(label || 'Your location') }
}

const MAP_ORIGIN_KEY = 'mt:exhibition:map-origin'
const FALLBACK_ORIGIN = { lat: 17.385, lng: 78.4867, label: 'Hyderabad' }

function originFromSearch(search = '') {
  const raw = String(search || '')
  const params = new URLSearchParams(raw.startsWith('?') ? raw.slice(1) : raw)
  return originPoint(params.get('from_lat'), params.get('from_lon'), 'Your location')
}

function readStoredMapOrigin() {
  if (typeof sessionStorage === 'undefined') return null
  try {
    const parsed = JSON.parse(sessionStorage.getItem(MAP_ORIGIN_KEY) || 'null')
    return originPoint(parsed?.lat, parsed?.lng, parsed?.label)
  } catch {
    return null
  }
}

function storeMapOrigin(point) {
  const origin = originPoint(point?.lat, point?.lng, point?.label)
  if (!origin) return null
  try {
    sessionStorage?.setItem(MAP_ORIGIN_KEY, JSON.stringify(origin))
  } catch {
    /* storage blocked */
  }
  return origin
}

function readGpsMapOrigin() {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return Promise.resolve(null)
  }
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve(
          originPoint(
            position?.coords?.latitude,
            position?.coords?.longitude,
            'Your location',
          ),
        )
      },
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 15000 },
    )
  })
}

let originResolve = null

/**
 * Resolve Exhibition Map Direction origin once per session:
 * URL from_lat/from_lon, else browser geolocation, else Hyderabad fallback.
 * `refresh` re-resolves on a new Exhibition home visit so a later session
 * does not keep an earlier origin.
 */
export function resolveExhibitionMapOrigin({ refresh = false } = {}) {
  const fromUrl = originFromSearch(
    typeof window !== 'undefined' ? window.location.search : '',
  )
  if (fromUrl) return Promise.resolve(storeMapOrigin(fromUrl))

  if (!refresh) {
    const stored = readStoredMapOrigin()
    if (stored) return Promise.resolve(stored)
  } else {
    try {
      sessionStorage?.removeItem(MAP_ORIGIN_KEY)
    } catch {
      /* storage blocked */
    }
  }

  if (originResolve) return originResolve
  originResolve = readGpsMapOrigin().then((gps) => {
    originResolve = null
    return storeMapOrigin(gps || FALLBACK_ORIGIN)
  })
  return originResolve
}

/**
 * Map Direction — reuse the working Google Maps launcher.
 * Origin is the session value resolved on Exhibition load.
 */
export function openExhibitionMapDirections() {
  const from =
    originFromSearch(typeof window !== 'undefined' ? window.location.search : '') ||
    readStoredMapOrigin() ||
    FALLBACK_ORIGIN
  openGoogleDirections(
    from,
    { lat: EXHIBITION.lat, lng: EXHIBITION.lng, label: EXHIBITION.venue },
    'driving',
  )
  return true
}

function exhibitionAuthHeaders(guestToken) {
  if (!ordersApiKey) {
    throw new Error('Missing VITE_ORDERS_API_KEY')
  }
  const headers = { 'X-API-Key': ordersApiKey }
  if (guestToken) headers.Authorization = `Bearer ${guestToken}`
  return headers
}

/** Guest calls: surface server `message`; 401 means the guest token must be re-issued via OTP. */
function guestApiError(err) {
  const out = toExhibitionApiError(err, {
    401: 'Your mobile verification has expired. Please verify your mobile number again.',
    403: 'This order belongs to a different mobile number.',
  })
  if (out.status === 401) out.guestTokenExpired = true
  return out
}

function paiseToInr(paise) {
  const n = Number(paise)
  if (!Number.isFinite(n) || n < 0) return null
  return n / 100
}

function todayDateKey(date = new Date()) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function bookingDateKey(booking) {
  if (typeof booking?.bookingDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(booking.bookingDate)) {
    return booking.bookingDate
  }
  const ms = parseExhibitionDateMs(booking?.booked_at || booking?.created_at || booking?.createdAt)
  return ms ? todayDateKey(new Date(ms)) : ''
}

const RECENT_MOBILES_KEY = 'meeticket_exhibition_recent_mobiles_v1'

export function rememberExhibitionMobile(mobile) {
  const clean = String(mobile || '').replace(/\D/g, '')
  if (!/^[6-9]\d{9}$/.test(clean) || typeof localStorage === 'undefined') return
  try {
    const prev = JSON.parse(localStorage.getItem(RECENT_MOBILES_KEY) || '[]')
    const next = [clean, ...(Array.isArray(prev) ? prev.filter((m) => m !== clean) : [])].slice(0, 5)
    localStorage.setItem(RECENT_MOBILES_KEY, JSON.stringify(next))
  } catch {
    /* ignore */
  }
}

/** Up to `limit` (default 2) previously used valid 10-digit mobile numbers from localStorage. */
export function getRecentExhibitionMobiles(limit = 2) {
  const out = []
  const push = (m) => {
    const clean = String(m || '').replace(/\D/g, '')
    if (/^[6-9]\d{9}$/.test(clean) && !out.includes(clean)) out.push(clean)
  }
  if (typeof localStorage !== 'undefined') {
    try {
      const saved = JSON.parse(localStorage.getItem(RECENT_MOBILES_KEY) || '[]')
      if (Array.isArray(saved)) saved.forEach(push)
    } catch {
      /* ignore */
    }
  }
  for (const b of Object.values(readStore())) push(b?.mobile)
  return out.slice(0, limit)
}

function bookingStatusRank(booking) {
  const status = String(booking?.status || '').toUpperCase()
  if (status === 'USED' || status === 'EXPIRED') return 4
  if (status === 'VALID' || status === 'CONFIRMED') return 3
  if (status === 'PENDING') return 1
  return 0
}

function bookingOrderKey(booking) {
  return String(booking?.orderId || booking?.order_id || booking?.bookingId || booking?.booking_id || '').trim()
}

function bookingIds(booking) {
  return [booking?.orderId, booking?.order_id, booking?.bookingId, booking?.booking_id]
    .map((value) => String(value || '').trim())
    .filter(Boolean)
}

/** Keep the confirmed ticket when the same order was stored twice (EXH-… then MTK-…). */
function preferBooking(current, incoming) {
  if (!current) return incoming
  if (!incoming) return current
  return bookingStatusRank(incoming) > bookingStatusRank(current)
    ? { ...current, ...incoming }
    : { ...incoming, ...current }
}

function collapseStore(store) {
  const collapsed = {}
  for (const raw of Object.values(store || {})) {
    if (!raw || typeof raw !== 'object') continue
    const key = bookingOrderKey(raw)
    if (!key) continue
    collapsed[key] = preferBooking(collapsed[key], raw)
  }
  return collapsed
}

function storesMatch(a, b) {
  const aKeys = Object.keys(a || {})
  const bKeys = Object.keys(b || {})
  if (aKeys.length !== bKeys.length) return false
  return aKeys.every((key) => b[key] === a[key])
}

function readStore() {
  if (typeof localStorage === 'undefined') return {}
  try {
    const parsed = JSON.parse(localStorage.getItem(STORE_KEY) || '{}')
    if (!parsed || typeof parsed !== 'object') return {}
    const today = todayDateKey()
    const kept = {}
    for (const [k, v] of Object.entries(parsed)) {
      if (v && typeof v === 'object' && bookingDateKey(v) === today) {
        kept[k] = v
      }
    }
    const collapsed = collapseStore(kept)
    if (!storesMatch(parsed, collapsed)) writeStore(collapsed)
    return collapsed
  } catch {
    return {}
  }
}

function writeStore(store) {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(store))
  } catch {
    /* storage full / blocked */
  }
}

function findLocalBooking(id) {
  const needle = String(id || '').trim()
  if (!needle) return null
  const store = readStore()
  if (store[needle]) return store[needle]
  return Object.values(store).find((booking) => bookingIds(booking).includes(needle)) || null
}

function saveBooking(booking) {
  const store = readStore()
  const bookingDate = bookingDateKey(booking) || todayDateKey()
  const key = bookingOrderKey(booking)
  const prev = key ? store[key] : null
  // Incoming/network fields win. Local cache is only a fallback for missing keys.
  const enriched = { ...(prev || {}), ...booking, bookingDate }
  if (bookingDate === todayDateKey() && key) {
    store[key] = enriched
    writeStore(collapseStore(store))
  }
  if (enriched.mobile) rememberExhibitionMobile(enriched.mobile)
  return enriched
}

/**
 * Normalize create-order / detail / status payloads into the success-page booking shape.
 * Detail API: GET /api/exhibition/orders/{orderId}
 *   { order_id, booking_id, tickets, amount_paise, pg_status, status: VALID, … }
 */
function normalizeExhibitionOrder(raw, fallback = {}) {
  const nested = raw?.data && typeof raw.data === 'object' ? raw.data : raw?.response || raw || {}
  const orderId = String(
    nested.order_id || nested.orderId || fallback.orderId || fallback.order_id || '',
  ).trim()
  const bookingId = String(
    nested.booking_id || nested.bookingId || nested.BookingId || fallback.bookingId || '',
  ).trim()
  if (!orderId && !bookingId) return null

  const tickets =
    Number(nested.tickets ?? fallback.tickets) || Number(fallback.tickets) || 0
  const amountPaise = Number(nested.amount_paise ?? nested.amountPaise)
  const amountFromPaise = paiseToInr(amountPaise)
  const amount =
    amountFromPaise != null
      ? amountFromPaise
      : Number(nested.amount ?? fallback.amount) || exhibitionTotals({ tickets }).amount

  const ticketStatus = String(nested.status || fallback.status || 'PENDING').toUpperCase()
  const displayId = bookingId || orderId
  // v2.0: entry QR must come from `qr` (same as `booking_id`, MTK-...), NEVER `order_id`.
  const qr = nested.qr != null ? String(nested.qr).trim() || null : null
  const qrValue = qr || (bookingId && bookingId !== orderId ? bookingId : '')

  return {
    ...fallback,
    order_id: orderId || displayId,
    orderId: orderId || displayId,
    bookingId: displayId,
    booking_id: bookingId || null,
    event_code: nested.event_code || nested.eventCode || fallback.event_code || null,
    mobile: nested.mobile != null ? String(nested.mobile) : fallback.mobile,
    tickets,
    amount_paise: Number.isFinite(amountPaise) ? amountPaise : Math.round(amount * 100),
    amount,
    pg_status: nested.pg_status ?? nested.pgStatus ?? fallback.pg_status ?? null,
    booked_at: nested.booked_at ?? nested.bookedAt ?? fallback.booked_at ?? null,
    expires_at: nested.expires_at ?? nested.expiresAt ?? fallback.expires_at ?? null,
    used_at: nested.used_at ?? nested.usedAt ?? fallback.used_at ?? null,
    qr,
    qrValue,
    status: ticketStatus,
    venue: fallback.venue || EXHIBITION.venue,
  }
}

/** Dummy confirmed booking for `/exhibition/success?preview=1` (design review). */
export const EXHIBITION_PREVIEW_BOOKING = {
  orderId: 'EXH-PREVIEW',
  bookingId: '1137238',
  mobile: '9901123456',
  tickets: 1,
  amount: 50,
  venue: EXHIBITION.venue,
  qrValue: '1137238',
  status: 'VALID',
  booked_at: '2026-12-08 11:46:40',
  createdAt: 0,
}

export function exhibitionOrderDetailUrl(orderId) {
  const id = getOrderId({ order_id: orderId, orderId }) ?? orderId
  if (!urls.exhibitionOrders || !id) return ''
  return `${urls.exhibitionOrders}/${encodeURIComponent(id)}`
}

export function exhibitionOrderPgInitiateUrl(orderId) {
  const id = getOrderId({ order_id: orderId, orderId }) ?? orderId
  if (!urls.exhibitionOrders || !id) return ''
  return `${urls.exhibitionOrders}/${encodeURIComponent(id)}/pg/initiate`
}

export function exhibitionOrderPgStatusUrl(orderId) {
  const id = getOrderId({ order_id: orderId, orderId }) ?? orderId
  if (!urls.exhibitionOrders || !id) return ''
  return `${urls.exhibitionOrders}/${encodeURIComponent(id)}/pg/status`
}

/**
 * Guest order (OTP-verified, no user_id):
 *   POST /api/exhibition/orders  Authorization: Bearer <guest_token>  body: { tickets }
 * The server takes the mobile from the token. `mobile` here is only kept for the local store.
 */
async function createExhibitionGuestOrder({ mobile, tickets, guestToken }, { signal } = {}) {
  if (!urls.exhibitionOrders) throw new Error('Exhibition orders API URL is not configured')
  const totals = exhibitionTotals({ tickets })
  const base = {
    mobile: String(mobile || '').trim(),
    tickets: totals.tickets,
    amount: totals.amount,
    venue: EXHIBITION.venue,
    createdAt: Date.now(),
    status: 'PENDING',
  }

  let data
  try {
    data = await PostRequest(
      urls.exhibitionOrders,
      { tickets: base.tickets },
      { signal, headers: exhibitionAuthHeaders(guestToken) },
    )
  } catch (err) {
    throw guestApiError(err)
  }
  const order = normalizeExhibitionOrder(data, base)
  if (!order) throw new Error('Order failed — no order_id returned')
  saveBooking({ ...order, bookingId: order.orderId, mobile: base.mobile, guest: true })
  return { ...order, guest: true }
}

/**
 * Read live exhibition config from GET /api/config (X-API-Key).
 * `exhibitionGuestOtpRequired` is false by default so MeeTicket can toggle OTP without a release.
 */
export async function fetchExhibitionConfig({ signal } = {}) {
  if (!urls.exhibitionConfig) return { exhibitionGuestOtpRequired: false }
  const data = await GetRequest(
    urls.exhibitionConfig,
    {},
    { signal, headers: exhibitionAuthHeaders() },
  )
  return {
    exhibitionGuestOtpRequired: Boolean(data?.exhibitionGuestOtpRequired),
  }
}

/**
 * Guest order without OTP (when `exhibitionGuestOtpRequired` is false):
 *   POST /api/exhibition/orders  body: { mobile, tickets }  (no user_id, no Authorization)
 */
async function createExhibitionGuestNoOtpOrder({ mobile, tickets }, { signal } = {}) {
  if (!urls.exhibitionOrders) throw new Error('Exhibition orders API URL is not configured')
  const cleanMobile = String(mobile || '').replace(/\D/g, '')
  if (!/^[6-9]\d{9}$/.test(cleanMobile)) {
    throw new Error('Enter a valid 10-digit Indian mobile number')
  }
  const totals = exhibitionTotals({ tickets })
  const base = {
    mobile: cleanMobile,
    tickets: totals.tickets,
    amount: totals.amount,
    venue: EXHIBITION.venue,
    createdAt: Date.now(),
    status: 'PENDING',
  }
  const data = await PostRequest(
    urls.exhibitionOrders,
    { mobile: cleanMobile, tickets: base.tickets },
    { signal, headers: exhibitionAuthHeaders() },
  )
  const order = normalizeExhibitionOrder(data, base)
  if (!order) throw new Error('Order failed — no order_id returned')
  saveBooking({ ...order, bookingId: order.orderId, mobile: cleanMobile, guest: true })
  return { ...order, guest: true }
}

/**
 * Create an exhibition entry order.
 * Live: POST {VITE_ORDERS_BASE_URL}/api/exhibition/orders
 *   body: { mobile, tickets, user_id }
 *   → { order_id, tickets, amount_paise }
 * Mock fallback when orders URL is unconfigured.
 * Pass `guestToken` for an OTP-verified guest order, or `guestNoOtp: true` when OTP is off.
 */
export async function createExhibitionOrder(
  { mobile, tickets, userId, guestToken, guestNoOtp },
  { signal } = {},
) {
  if (guestToken) {
    return createExhibitionGuestOrder({ mobile, tickets, guestToken }, { signal })
  }
  if (guestNoOtp) {
    return createExhibitionGuestNoOtpOrder({ mobile, tickets }, { signal })
  }
  const totals = exhibitionTotals({ tickets })
  const base = {
    mobile: String(mobile || '').trim(),
    userId: resolveEntryUserId(userId),
    tickets: totals.tickets,
    amount: totals.amount,
    venue: EXHIBITION.venue,
    createdAt: Date.now(),
    status: 'PENDING',
  }

  if (!base.userId) {
    throw new Error('Missing user_id — open Exhibition with ?user_id=…&mobile=…&src=…')
  }
  if (!/^\d{10}$/.test(base.mobile.replace(/\D/g, '').slice(-10))) {
    throw new Error('Missing mobile — open Exhibition with ?user_id=…&mobile=…&src=…')
  }

  if (urls.exhibitionOrders) {
    const data = await PostRequest(
      urls.exhibitionOrders,
      {
        mobile: base.mobile.replace(/\D/g, '').slice(-10),
        tickets: base.tickets,
        user_id: base.userId,
      },
      { signal, headers: exhibitionAuthHeaders() },
    )
    const order = normalizeExhibitionOrder(data, base)
    if (!order) throw new Error('Order failed — no order_id returned')
    saveBooking({
      ...order,
      bookingId: order.orderId,
      mobile: base.mobile.replace(/\D/g, '').slice(-10),
      userId: base.userId,
      venue: EXHIBITION.venue,
      createdAt: base.createdAt,
    })
    return order
  }

  // Mock fallback: EXH- order id, instantly confirmed (no Paytm).
  const orderId = `EXH-MOCK-${String(1000000 + Math.floor(Math.random() * 9000000))}`
  const order = normalizeExhibitionOrder(
    { order_id: orderId, tickets: base.tickets, amount_paise: Math.round(base.amount * 100) },
    { ...base, status: 'CONFIRMED', qrValue: orderId },
  )
  saveBooking({
    ...order,
    bookingId: orderId,
    mobile: base.mobile.replace(/\D/g, '').slice(-10),
    userId: base.userId,
    venue: EXHIBITION.venue,
    createdAt: base.createdAt,
    status: 'CONFIRMED',
  })
  return { ...order, mockConfirmed: true }
}

/**
 * POST /api/exhibition/orders/{orderId}/pg/initiate — Paytm JS Checkout (main MID).
 * Response shape matches journey: { success, pgdata: { order_id, mid, txnToken, amount, checkoutJsUrl } }.
 */
export async function initiateExhibitionPg(orderId, { signal, guestToken } = {}) {
  const url = exhibitionOrderPgInitiateUrl(orderId)
  if (!url) throw new Error('Exhibition orders API URL is not configured')

  const resolvedOrderId = getOrderId({ order_id: orderId, orderId }) ?? orderId

  if (import.meta.env.DEV) {
    console.info('[exhibition] POST', url, {
      orderId: resolvedOrderId,
      headers: guestToken ? ['X-API-Key', 'Authorization'] : ['X-API-Key'],
    })
  }

  let data
  try {
    data = await PostRequest(url, null, {
      signal,
      noBody: true,
      headers: exhibitionAuthHeaders(guestToken),
    })
  } catch (err) {
    throw guestToken ? guestApiError(err) : err
  }

  if (data?.success === false || (Array.isArray(data?.pgdata) && data.pgdata.length === 0)) {
    throw new Error(
      (typeof data?.message === 'string' && data.message.trim()) ||
        'Could not start payment right now. Please try again.',
    )
  }

  return normalizePgInitiateResponse(data, { orderId: resolvedOrderId })
}

/**
 * POST /api/exhibition/orders/{orderId}/pg/status — verify payment / issue booking id.
 * Poll while `ispolling` is true. `booking_id` is issued once payment succeeds.
 */
export async function fetchExhibitionPgStatus(orderId, { signal } = {}) {
  const url = exhibitionOrderPgStatusUrl(orderId)
  if (!url) throw new Error('Exhibition orders API URL is not configured')

  const resolvedOrderId = getOrderId({ order_id: orderId, orderId }) ?? orderId

  return dedupeInFlight(`exhibition-pg-status:${resolvedOrderId}`, async () => {
    if (import.meta.env.DEV) {
      console.info('[exhibition] POST', url, { orderId: resolvedOrderId, headers: ['X-API-Key'] })
    }

    const data = await PostRequest(url, null, {
      signal,
      noBody: true,
      headers: exhibitionAuthHeaders(),
    })

    const normalized = normalizePgStatusResponse(data, { orderId: resolvedOrderId })
    const bookingId = String(data?.booking_id || data?.bookingId || '').trim()

    // API issues booking_id once payment succeeds — treat as TXN_SUCCESS for shared poll helpers.
    if (bookingId && !isPgPaymentFailed(normalized)) {
      const booking = normalizeExhibitionOrder(data, {
        orderId: resolvedOrderId,
        status: 'VALID',
      })
      if (booking) saveBooking(booking)

      return {
        ...normalized,
        ...data,
        booking_id: bookingId,
        bookingId,
        pg_status: 'TXN_SUCCESS',
        pgStatus: 'TXN_SUCCESS',
      }
    }

    return {
      ...normalized,
      ...data,
      booking_id: bookingId || null,
    }
  })
}

/** Create exhibition order then POST …/pg/initiate — Paytm iframe uses same pgdata as journey. */
export async function createExhibitionOrderAndInitiatePg(input, { signal } = {}) {
  const order = await createExhibitionOrder(input, { signal })
  if (order.mockConfirmed) {
    return { ...order, pgInitiate: null, payAtPickupOnly: false, flow: 'exhibition' }
  }
  const pgInitiate = await initiateExhibitionPg(getOrderId(order), {
    signal,
    guestToken: input?.guestToken,
  })
  return { ...order, pgInitiate, flow: 'exhibition' }
}

/** @deprecated Prefer createExhibitionOrderAndInitiatePg — kept for older call sites. */
export async function bookExhibitionTickets(input, options) {
  return createExhibitionOrderAndInitiatePg(input, options)
}

export function isExhibitionOrderId(orderId) {
  const id = String(orderId || '').trim().toUpperCase()
  return id.startsWith('EXH-')
}

/** Mark a locally stored booking confirmed after Paytm success. */
export function confirmExhibitionBooking(orderId, patch = {}) {
  const id = String(orderId || '').trim()
  if (!id) return null
  const prev = findLocalBooking(id) || { orderId: id, bookingId: id, qrValue: id }
  const bookingId = String(patch.bookingId || patch.booking_id || prev.bookingId || id).trim()
  return saveBooking({
    ...prev,
    ...patch,
    orderId: id,
    order_id: id,
    bookingId,
    booking_id: patch.booking_id || prev.booking_id || bookingId,
    qrValue: String(patch.qrValue || bookingId),
    status: String(patch.status || 'VALID').toUpperCase(),
  })
}

/**
 * GET /api/exhibition/orders/{orderId} — booking details for success / shareable `?order=` URLs.
 * Success page uses the network payload only; localStorage is not a display fallback.
 */
export async function fetchExhibitionOrder(orderId, { signal } = {}) {
  const id = String(orderId || '').trim()
  if (!id) return null
  const url = exhibitionOrderDetailUrl(id)
  if (!url) throw new Error('Exhibition orders API URL is not configured')

  if (import.meta.env.DEV) {
    console.info('[exhibition] GET', url, { orderId: id, headers: ['X-API-Key'] })
  }
  const data = await GetRequest(url, {}, { signal, headers: exhibitionAuthHeaders() })
  const booking = normalizeExhibitionOrder(data, { orderId: id, venue: EXHIBITION.venue })
  if (booking) saveBooking(booking)
  return booking
}

/** @deprecated Prefer fetchExhibitionOrder — alias for success page. */
export async function fetchExhibitionBooking(orderId, options) {
  return fetchExhibitionOrder(orderId, options)
}

/** Parse ISO or `YYYY-MM-DD HH:mm:ss` into ms timestamp (Safari-safe). */
function parseExhibitionDateMs(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  const str = String(value || '').trim()
  if (!str) return 0
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(str) ? str.replace(' ', 'T') : str
  const ms = Date.parse(normalized)
  return Number.isFinite(ms) ? ms : 0
}

/** Format booking timestamp as `10 Dec 2026, 05:32 PM`. */
export function formatExhibitionBookedAt(ts) {
  const ms = parseExhibitionDateMs(ts)
  if (!ms) return ''
  const date = new Date(ms)
  const day = String(date.getDate()).padStart(2, '0')
  const month = date.toLocaleString('en-IN', { month: 'short' })
  const year = date.getFullYear()
  const time = date
    .toLocaleString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })
    .toUpperCase()
  return `${day} ${month} ${year}, ${time}`
}

/** Exhibition entry pass is valid for current-day entry only. */
export function isExhibitionTicketExpired(booking) {
  const status = String(booking?.status || '').toUpperCase()
  if (status === 'EXPIRED') return true
  const expiresMs = parseExhibitionDateMs(booking?.expiresAt || booking?.expires_at)
  if (expiresMs) return Date.now() > expiresMs
  const createdMs = parseExhibitionDateMs(booking?.createdAt || booking?.booked_at)
  if (!createdMs) return false
  const date = new Date(createdMs)
  const endOfDay = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999)
  return Date.now() > endOfDay.getTime()
}

function normalizeTicketListItem(raw) {
  if (!raw || typeof raw !== 'object') return null
  const orderId = String(raw.order_id || raw.orderId || raw.booking_id || raw.bookingId || '').trim()
  const bookingId = String(raw.booking_id || raw.bookingId || orderId).trim()
  if (!orderId && !bookingId) return null
  const tickets = bookingTicketCount(raw)
  const amountFromPaise = paiseToInr(raw.amount_paise ?? raw.amountPaise)
  const amount =
    amountFromPaise != null
      ? amountFromPaise
      : Number(raw.amount) || exhibitionTotals({ tickets }).amount
  const createdAt = parseExhibitionDateMs(raw.booked_at || raw.created_at || raw.createdAt)
  const expiresAt = parseExhibitionDateMs(raw.expires_at || raw.expiresAt)
  return {
    ...raw,
    orderId: orderId || bookingId,
    bookingId: bookingId || orderId,
    tickets,
    amount,
    createdAt,
    expiresAt,
    status: String(raw.status || 'PENDING').toUpperCase(),
  }
}

function ticketMatchIds(item) {
  return [item?.orderId, item?.order_id, item?.bookingId, item?.booking_id]
    .map((value) => String(value || '').trim())
    .filter(Boolean)
}

function ticketsShareId(a, b) {
  const ids = new Set(ticketMatchIds(a))
  return ticketMatchIds(b).some((id) => ids.has(id))
}

/** Same order: network wins. Different orders: keep both. */
function mergeExhibitionTicketLists(local, remote) {
  const merged = []
  const usedRemote = new Set()

  for (const localItem of local) {
    const remoteItem = remote.find((item) => ticketsShareId(localItem, item))
    if (remoteItem) {
      usedRemote.add(remoteItem)
      merged.push(remoteItem)
    } else {
      merged.push(localItem)
    }
  }

  for (const remoteItem of remote) {
    if (usedRemote.has(remoteItem)) continue
    if (merged.some((item) => ticketsShareId(item, remoteItem))) continue
    merged.push(remoteItem)
  }

  return merged.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
}

/** Locally saved exhibition bookings for today on this device, newest first. */
export function listLocalExhibitionBookings({ mobile } = {}) {
  const filterMobile = String(mobile || '').replace(/\D/g, '')
  const store = readStore()
  const byOrder = new Map()
  for (const raw of Object.values(store)) {
    const item = normalizeTicketListItem(raw)
    if (!item) continue
    if (filterMobile && String(item.mobile || '').replace(/\D/g, '') !== filterMobile) continue
    const key = item.orderId || item.bookingId
    byOrder.set(key, preferBooking(byOrder.get(key), item))
  }
  return [...byOrder.values()].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
}

/**
 * Fetch exhibition tickets for the list screen:
 * - Guest with `guestToken`: GET /api/exhibition/guest/bookings
 * - Otherwise: GET /api/exhibition/users/{identifier}/bookings
 *   identifier is mobile when present, otherwise user id.
 * Merges with today's local bookings (filtered by `mobile` when provided).
 */
export async function fetchExhibitionTickets({ userId, guestToken, mobile, signal } = {}) {
  const local = listLocalExhibitionBookings({ mobile })
  const filterMobile = String(mobile || '').replace(/\D/g, '')
  const identifierMobile = /^[6-9]\d{9}$/.test(filterMobile) ? filterMobile : ''
  const resolvedUserId = guestToken ? '' : resolveEntryUserId(userId)
  const identifier = identifierMobile || resolvedUserId
  const url = guestToken
    ? urls.exhibitionGuestBookings
    : identifier && urls.exhibitionUserBookings
      ? `${urls.exhibitionUserBookings}/${encodeURIComponent(identifier)}/bookings`
      : ''

  if (!url) return local

  try {
    const data = await GetRequest(url, {}, { signal, headers: exhibitionAuthHeaders(guestToken) })
    const rows = Array.isArray(data?.bookings) ? data.bookings : Array.isArray(data) ? data : []
    const remote = rows
      .map(normalizeTicketListItem)
      .filter(Boolean)
      .filter((item) => {
        if (!filterMobile) return true
        const itemMobile = String(item.mobile || '').replace(/\D/g, '')
        return !itemMobile || itemMobile === filterMobile
      })

    return mergeExhibitionTicketLists(local, remote)
  } catch (err) {
    if (err?.name === 'AbortError') throw err
    if (local.length > 0) return local
    throw err
  }
}
