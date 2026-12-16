import { walkerPassDefaultParkId, urls } from './config'
import { GetRequest, PostRequest } from './client'
import { getUserContext, resolveEntryUserId } from '../lib/userContext'
import annualImg from '../features/walkerPass/assets/annual.png'
import monthlyImg from '../features/walkerPass/assets/monthly.png'
import halfYearlyImg from '../features/walkerPass/assets/half-yearly.png'
import quarterlyImg from '../features/walkerPass/assets/quarterly.png'

const SELECTED_PASS_KEY = 'mt:walker-pass:selected'
const LAST_APPLY_KEY = 'mt:walker-pass:last-apply'
const MESEWA_HEADERS = {
  'x-meesewa-version': '5.1',
  'x-meesewa-code': 'meeseva',
}

const PASS_COLORS = ['#3880FF', '#00684D', '#008B8B', '#0B1220']

function toNumber(value) {
  const n = Number(String(value ?? '').replace(/,/g, ''))
  return Number.isFinite(n) ? n : 0
}

function formatInr(amount) {
  return `₹${toNumber(amount).toLocaleString('en-IN')}`
}

function titleCasePassName(name) {
  return String(name || '')
    .replace(/\s+/g, ' ')
    .trim()
}

/** MeeTicket login JWT from WebView `?mbt=` (stored as metroBearerToken). */
export function getWalkerPassBearerToken() {
  return String(getUserContext()?.metroBearerToken || '').trim()
}

export function walkerPassAuthHeaders(extra = {}) {
  const token = getWalkerPassBearerToken()
  if (!token) {
    throw new Error('Missing mbt — open Walker’s Pass with ?mbt=<token> in the URL')
  }
  return {
    accept: '*/*',
    Authorization: `Bearer ${token}`,
    ...MESEWA_HEADERS,
    ...extra,
  }
}

/** Prefer URL/session `userId`, then env fallback, else JWT `UserId` claim. */
export function getWalkerPassCustomerId() {
  const fromEntry = resolveEntryUserId()
  if (fromEntry) return fromEntry
  const token = getWalkerPassBearerToken()
  if (!token) return ''
  try {
    const payload = JSON.parse(atob(token.split('.')[1] || ''))
    return String(
      payload?.UserId || payload?.userId || payload?.sub || payload?.uid || '',
    ).trim()
  } catch {
    return ''
  }
}

export function resolveWalkerParkId(searchOrParams) {
  const params =
    searchOrParams instanceof URLSearchParams
      ? searchOrParams
      : new URLSearchParams(
          String(searchOrParams || '').startsWith('?')
            ? String(searchOrParams).slice(1)
            : String(searchOrParams || ''),
        )
  const fromQuery = String(params.get('parkId') || params.get('park_id') || '').trim()
  return fromQuery || walkerPassDefaultParkId
}

export function rememberSelectedWalkerPass(pass) {
  if (typeof sessionStorage === 'undefined' || !pass?.id) return
  sessionStorage.setItem(SELECTED_PASS_KEY, JSON.stringify(pass))
}

export function readSelectedWalkerPass(passId) {
  if (typeof sessionStorage === 'undefined') return null
  try {
    const raw = sessionStorage.getItem(SELECTED_PASS_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (passId && String(parsed?.id) !== String(passId)) return null
    return parsed
  } catch {
    return null
  }
}

export function rememberWalkerApplyResult(payload) {
  if (typeof sessionStorage === 'undefined' || !payload) return
  sessionStorage.setItem(LAST_APPLY_KEY, JSON.stringify({ ...payload, at: Date.now() }))
}

export function readWalkerApplyResult() {
  if (typeof sessionStorage === 'undefined') return null
  try {
    const raw = sessionStorage.getItem(LAST_APPLY_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function pickPassImage(name = '') {
  const lower = String(name).toLowerCase()
  if (lower.includes('annual') || lower.includes('year')) return annualImg
  if (lower.includes('half')) return halfYearlyImg
  if (lower.includes('quarter')) return quarterlyImg
  return monthlyImg
}

function passKind(name = '') {
  const lower = String(name).toLowerCase()
  if (lower.includes('annual') || lower.includes('year')) return 'annual'
  if (lower.includes('half')) return 'half-yearly'
  if (lower.includes('quarter')) return 'quarterly'
  return 'monthly'
}

function parseDescriptionLines(raw) {
  const text = String(raw || '').replace(/\r\n/g, '\n').trim()
  if (!text) return []
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .filter((line) => !/^\*+[^*]+\*+$/.test(line))
    .map((line) => line.replace(/^\d+\.\s*/, '').trim())
    .filter(Boolean)
}

function validityNote(pass) {
  if (pass?.perMonth) return 'Until month end'
  if (pass?.withinMonth) return 'Financial year'
  const kind = passKind(pass?.passName || pass?.name)
  if (kind === 'annual') return '365 Days'
  if (kind === 'quarterly') return '90 Days'
  if (kind === 'half-yearly') return '180 Days'
  return '30 Days'
}

function validityScope(pass) {
  if (pass?.perMonth) {
    return 'Valid till the end of the month of purchase'
  }
  if (pass?.withinMonth || passKind(pass?.passName || pass?.name) === 'annual') {
    return '1 Jul – 30 Jun financial year'
  }
  return validityNote(pass)
}

function normalizePass(item, index, parkId, facilityName, serviceId) {
  const masterId = item?.passLocationMasterId ?? item?.PassLocationMasterId
  if (masterId == null || masterId === '') return null
  const name = titleCasePassName(item?.passName || item?.PassName || "Walker's Pass")
  const amount = toNumber(item?.price ?? item?.Price)
  const kind = passKind(name)
  const descriptionLines = parseDescriptionLines(
    item?.passDescription || item?.PassDescription || '',
  )
  return {
    id: String(masterId),
    passLocationMasterId: Number(masterId) || masterId,
    parkId: String(parkId || '').trim(),
    serviceId: String(serviceId || '').trim(),
    facilityName: String(facilityName || "Walker's Pass").trim(),
    name,
    kind,
    price: formatInr(amount),
    priceNote: validityNote(item),
    amount,
    seniorCitizenPrice: toNumber(item?.seniorCitizenPrice ?? item?.SeniorCitizenPrice),
    seniorCitizenAge: toNumber(item?.seniorCitizenAge ?? item?.SeniorCitizenAge) || 60,
    isSeniorCitizenPass: Boolean(item?.isSeniorCitizenPass),
    perMonth: Boolean(item?.perMonth),
    withinMonth: Boolean(item?.withinMonth),
    badge: kind.replace('-', ' ').toUpperCase(),
    category: 'URBAN PARKS & BOTANICAL GARDEN',
    authority: 'GHMC & HMDA',
    serviceTier: facilityName || 'Walker’s Pass',
    validityScope: validityScope(item),
    rfid: '•••• 4092 RFID',
    colorCode: PASS_COLORS[index % PASS_COLORS.length],
    image: pickPassImage(name),
    scope: 'City & Sub-Urban Limits',
    feature: 'Valid once a day within park timings',
    footer: index === 0 ? 'Most popular' : 'Best value',
    descriptionLines:
      descriptionLines.length > 0
        ? descriptionLines.slice(0, 12)
        : [
            'This Walker’s Pass is issued subject to park rules and regulations.',
            'Valid once a day during notified morning and evening timings.',
            'To be produced on demand and not transferable.',
            'Amount not refundable under any circumstances.',
          ],
    raw: item,
  }
}

/**
 * GET Master/GetPassLocationMasters?parkId=
 * Requires `mbt` from entry URL (Bearer) + meeseva headers.
 */
export async function fetchWalkerPassTypes(parkId, { signal } = {}) {
  if (!urls.walkerPassLocations) {
    throw new Error('Park API is not configured (VITE_PARK_API_BASE_URL)')
  }
  const resolvedParkId = String(parkId || walkerPassDefaultParkId).trim()
  if (!resolvedParkId) throw new Error('Missing parkId')

  const data = await GetRequest(
    urls.walkerPassLocations,
    { parkId: resolvedParkId },
    { signal, headers: walkerPassAuthHeaders() },
  )

  const facilityName =
    data?.facility?.displayName || data?.facility?.name || "Walker's Pass"
  const services = Array.isArray(data?.service)
    ? data.service
    : Array.isArray(data?.services)
      ? data.services
      : []

  const passes = []
  for (const service of services) {
    const list = Array.isArray(service?.passes) ? service.passes : []
    for (const item of list) {
      const normalized = normalizePass(
        item,
        passes.length,
        resolvedParkId,
        facilityName,
        service?.id || service?.facilityId,
      )
      if (normalized) passes.push(normalized)
    }
  }

  return {
    parkId: resolvedParkId,
    facilityName,
    passes,
    raw: data,
  }
}

export async function loadWalkerPassDetails(passId, parkId, { signal } = {}) {
  const cached = readSelectedWalkerPass(passId)
  if (cached) return cached

  const catalog = await fetchWalkerPassTypes(parkId, { signal })
  const found = catalog.passes.find((p) => String(p.id) === String(passId))
  if (!found) throw new Error('Pass type not found for this park')
  rememberSelectedWalkerPass(found)
  return found
}

/**
 * POST Transaction/AddPassUserDetails (multipart).
 * Required by API validation: ParkId + UserImage (file).
 * Server often returns 500 after validation (DB save) — caller may continue to initiate.
 */
export async function addWalkerPassUserDetails(
  {
    parkId,
    passLocationMasterId,
    form,
    userImage,
    idProofImage,
  },
  { signal } = {},
) {
  if (!urls.walkerPassAddUser) {
    throw new Error('Park API is not configured (VITE_PARK_API_BASE_URL)')
  }
  if (!userImage) throw new Error('Profile photo is required')

  const body = new FormData()
  body.append('ParkId', String(parkId))
  body.append('UserImage', userImage, userImage.name || 'selfie.jpg')
  if (idProofImage) {
    body.append('IdProofImage', idProofImage, idProofImage.name || 'id-proof.jpg')
  }

  const fields = {
    PassLocationMasterId: String(passLocationMasterId ?? ''),
    passLocationMasterId: String(passLocationMasterId ?? ''),
    FullName: String(form?.fullName || '').trim(),
    Name: String(form?.fullName || '').trim(),
    MobileNumber: String(form?.mobile || '').trim(),
    PhoneNumber: String(form?.mobile || '').trim(),
    Email: String(form?.email || '').trim(),
    EmailId: String(form?.email || '').trim(),
    DateOfBirth: String(form?.dob || '').trim(),
    Dob: String(form?.dob || '').trim(),
    Age: String(form?.age || '').trim(),
    Gender: String(form?.gender || '').trim(),
    City: String(form?.city || '').trim(),
    Address: String(form?.address || '').trim(),
    Isd: String(form?.isd || '+91').trim(),
    UserId: getWalkerPassCustomerId(),
    CustomerId: getWalkerPassCustomerId(),
  }
  for (const [key, value] of Object.entries(fields)) {
    if (value !== '') body.append(key, value)
  }

  let response
  try {
    response = await fetch(urls.walkerPassAddUser, {
      method: 'POST',
      headers: walkerPassAuthHeaders({ Accept: 'application/json' }),
      body,
      signal,
    })
  } catch (error) {
    if (error?.name === 'AbortError') throw error
    const err = new Error(
      error?.message?.includes('Failed to fetch')
        ? 'Network error — check CORS or API availability'
        : error?.message || 'Network request failed',
    )
    err.cause = error
    throw err
  }

  const text = await response.text()
  let data = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    data = text?.trim() ? text.trim() : null
  }

  if (!response.ok) {
    const message =
      (data && typeof data === 'object' && (data.message || data.error || data.title)) ||
      (typeof data === 'string' && data) ||
      text?.slice(0, 200) ||
      `Request failed (${response.status})`
    const err = new Error(String(message))
    err.status = response.status
    err.body = data
    throw err
  }

  return {
    raw: data,
    passUserId:
      data?.passUserId ||
      data?.PassUserId ||
      data?.data?.passUserId ||
      data?.data?.PassUserId ||
      data?.id ||
      null,
  }
}

/**
 * POST v2/PaymentTransaction/IntiateTransactionforCard
 * Live path before Paytm. Spelling Intiate is intentional (server).
 */
export async function initiateWalkerPassPayment(
  {
    parkId,
    amount,
    paymentType = 'UPI',
    passLocationMasterId,
    passUserId,
  },
  { signal } = {},
) {
  if (!urls.walkerPassInitiatePayment) {
    throw new Error('Park API is not configured (VITE_PARK_API_BASE_URL)')
  }

  const customerId = getWalkerPassCustomerId()
  if (!customerId) {
    throw new Error('Missing user_id — open Walker’s Pass with ?user_id=…&mbt=…')
  }

  const payAmount = toNumber(amount)
  if (!(payAmount > 0)) throw new Error('Pass amount is missing')

  const payload = {
    parkId: String(parkId),
    customerId,
    paymentType,
    amount: String(payAmount),
  }
  if (passLocationMasterId != null && passLocationMasterId !== '') {
    payload.passLocationMasterId = Number(passLocationMasterId) || passLocationMasterId
  }
  if (passUserId != null && passUserId !== '') {
    payload.passUserId = passUserId
  }

  const data = await PostRequest(urls.walkerPassInitiatePayment, payload, {
    signal,
    headers: walkerPassAuthHeaders({ 'Content-Type': 'application/json' }),
  })

  const nested = data?.data && typeof data.data === 'object' ? data.data : data
  return {
    raw: data,
    orderId: String(nested?.orderId || nested?.OrderId || '').trim(),
    transId: String(nested?.transId || nested?.txnId || '').trim(),
    txnToken: String(nested?.txnToken || '').trim(),
    mid: String(nested?.mid || '').trim(),
    redirectUrl: String(nested?.redirectUrl || '').trim(),
    callbackUrl: String(nested?.callbackUrl || '').trim(),
  }
}

/**
 * Apply flow: register user (best-effort) → initiate payment.
 * Paytm checkout is skipped (same as Bus Pass).
 */
export async function submitWalkerPassApplication(
  {
    parkId,
    pass,
    form,
    userImage,
    idProofImage,
  },
  { signal } = {},
) {
  let passUserId = null
  let registerError = null

  try {
    const registered = await addWalkerPassUserDetails(
      {
        parkId,
        passLocationMasterId: pass?.passLocationMasterId ?? pass?.id,
        form,
        userImage,
        idProofImage,
      },
      { signal },
    )
    passUserId = registered.passUserId
  } catch (err) {
    if (err?.name === 'AbortError') throw err
    // Validation (400) should block; DB 500 after multipart accept is a known backend issue.
    if (err?.status && err.status < 500) throw err
    registerError = err?.message || 'Registration failed'
  }

  const payment = await initiateWalkerPassPayment(
    {
      parkId,
      amount: pass?.amount,
      passLocationMasterId: pass?.passLocationMasterId ?? pass?.id,
      passUserId,
    },
    { signal },
  )

  const result = {
    parkId,
    passId: String(pass?.id || ''),
    passName: pass?.name || '',
    amount: pass?.amount,
    passUserId,
    registerError,
    orderId: payment.orderId,
    transId: payment.transId,
    holderName: String(form?.fullName || '').trim(),
    mobile: String(form?.mobile || '').trim(),
    photoUrl: userImage ? URL.createObjectURL(userImage) : '',
  }
  rememberWalkerApplyResult(result)
  return result
}

/**
 * Normalize GET WalkersPass/ViewPass/{passUserDetailsId} payload.
 */
export function normalizeWalkerViewPass(raw) {
  const nested =
    raw?.data && typeof raw.data === 'object'
      ? raw.data
      : raw && typeof raw === 'object'
        ? raw
        : null
  if (!nested) return null

  return {
    bookingId: String(nested.bookingId || nested.BookingId || '').trim(),
    orderId: String(nested.orderId || nested.OrderId || '').trim(),
    passUserDetailsId: String(
      nested.passUserDetailsId ?? nested.PassUserDetailsId ?? '',
    ).trim(),
    userName: String(nested.userName || nested.UserName || '').trim(),
    userImage: String(nested.userImage || nested.UserImage || '').trim(),
    passName: String(nested.passName || nested.PassName || '').trim(),
    parkName: String(nested.parkName || nested.ParkName || '').trim(),
    passActualName: String(
      nested.passActualName || nested.PassActualName || '',
    ).trim(),
    dateOfBirth: String(nested.dateOfBirth || nested.DateOfBirth || '').trim(),
    gender: String(nested.gender || nested.Gender || '').trim(),
    mobileNumber: String(
      nested.mobileNumber || nested.MobileNumber || '',
    ).trim(),
    emergencyContactNumber: String(
      nested.emergencyContactNumber || nested.EmergencyContactNumber || '',
    ).trim(),
    price: toNumber(nested.price ?? nested.Price),
    validFrom: String(nested.validFrom || nested.ValidFrom || '').trim(),
    validTo: String(nested.validTo || nested.ValidTo || '').trim(),
    isExpired: Boolean(nested.isExpired ?? nested.IsExpired),
    passDescription: String(
      nested.passDescription || nested.PassDescription || '',
    ).trim(),
    raw: nested,
  }
}

/**
 * GET /WalkersPass/ViewPass/{passUserDetailsId}
 * Header: Authorization Bearer only (login token). No body / query.
 */
export async function viewWalkerPass(passUserDetailsId, { signal } = {}) {
  if (!urls.walkerPassView) {
    throw new Error('Park API is not configured (VITE_PARK_API_BASE_URL)')
  }
  const id = String(passUserDetailsId || '').trim()
  if (!id) throw new Error('Missing passUserDetailsId')
  const token = getWalkerPassBearerToken()
  if (!token) {
    throw new Error('Missing mbt — open Walker’s Pass with ?mbt=<token> in the URL')
  }

  // Path-only GET — do not append `?` / query string.
  const data = await GetRequest(
    `${urls.walkerPassView}/${encodeURIComponent(id)}`,
    {},
    {
      signal,
      headers: {
        accept: '*/*',
        Authorization: `Bearer ${token}`,
      },
    },
  )
  return normalizeWalkerViewPass(data)
}

/**
 * GET WalkersPass/GetParkPassesHistory
 */
export async function fetchWalkerPassHistory(
  { parkId, pageIndex = 0 } = {},
  { signal } = {},
) {
  if (!urls.walkerPassHistory) {
    throw new Error('Park API is not configured (VITE_PARK_API_BASE_URL)')
  }
  return GetRequest(
    `${urls.walkerPassHistory}?`,
    {
      parkId: parkId || walkerPassDefaultParkId,
      PageIndex: pageIndex,
    },
    { signal, headers: walkerPassAuthHeaders() },
  )
}
