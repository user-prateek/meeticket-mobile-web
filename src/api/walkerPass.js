import { walkerPassDefaultParkId, urls } from './config'
import { GetRequest, PostRequest } from './client'
import { getUserContext, resolveEntryUserId } from '../lib/userContext'
import annualImg from '../features/walkerPass/assets/annual.png'
import monthlyImg from '../features/walkerPass/assets/monthly.png'
import halfYearlyImg from '../features/walkerPass/assets/half-yearly.png'
import quarterlyImg from '../features/walkerPass/assets/quarterly.png'

const SELECTED_PASS_KEY = 'mt:walker-pass:selected'
const LAST_APPLY_KEY = 'mt:walker-pass:last-apply'
const PENDING_PAYMENT_KEY = 'mt:walker-pass:pending-payment'
const ORDER_STATUS_POLL_MS = 4000
const ORDER_STATUS_MAX_ATTEMPTS = 15
const WEB_APK_VERSION = 'web-1.0'
const WEB_MODEL = 'WEB'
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
  // Park API CORS only allows Content-Type + Authorization; x-meesewa-* fails preflight.
  return {
    accept: '*/*',
    Authorization: `Bearer ${token}`,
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

export function readSelectedWalkerPass(passId, parkId) {
  if (typeof sessionStorage === 'undefined') return null
  try {
    const raw = sessionStorage.getItem(SELECTED_PASS_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (passId && String(parsed?.id) !== String(passId)) return null
    if (parkId && String(parsed?.parkId || '') !== String(parkId)) return null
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

export function rememberPendingWalkerPassPayment(payload) {
  if (typeof sessionStorage === 'undefined' || !payload) return
  sessionStorage.setItem(PENDING_PAYMENT_KEY, JSON.stringify({ ...payload, at: Date.now() }))
}

export function readPendingWalkerPassPayment() {
  if (typeof sessionStorage === 'undefined') return null
  try {
    const raw = sessionStorage.getItem(PENDING_PAYMENT_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function clearPendingWalkerPassPayment() {
  if (typeof sessionStorage === 'undefined') return
  sessionStorage.removeItem(PENDING_PAYMENT_KEY)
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

function normalizePass(item, index, parkId, facilityName, serviceId, facilityId) {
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
    facilityId: String(facilityId || '').trim(),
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
 * Plain GET without auth or custom headers (avoids CORS preflight).
 */
export async function fetchWalkerPassTypes(parkId, { signal } = {}) {
  if (!urls.walkerPassLocations) {
    throw new Error('Park API is not configured (VITE_PARK_API_BASE_URL)')
  }
  const resolvedParkId = String(parkId || walkerPassDefaultParkId).trim()
  if (!resolvedParkId) throw new Error('Missing parkId')

  const url = `${urls.walkerPassLocations}${new URLSearchParams({ parkId: resolvedParkId }).toString()}`
  let response
  try {
    response = await fetch(url, { signal })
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

  const facilityName =
    data?.facility?.displayName || data?.facility?.name || "Walker's Pass"
  const facilityId = data?.facility?.id || data?.facility?.facilityId || ''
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
        service?.id || service?.serviceId,
        facilityId || service?.facilityId,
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
  const cached = readSelectedWalkerPass(passId, parkId)
  if (cached) return cached

  const catalog = await fetchWalkerPassTypes(parkId, { signal })
  const found = catalog.passes.find((p) => String(p.id) === String(passId))
  if (!found) throw new Error('Pass type not found for this park')
  rememberSelectedWalkerPass(found)
  return found
}

/**
 * POST Transaction/AddPassUserDetails (multipart/form-data).
 * Field names match ParkApiv2 Swagger.
 */
export async function addWalkerPassUserDetails(
  {
    parkId,
    passLocationMasterId,
    form,
    userImage,
    idCardImage,
  },
  { signal } = {},
) {
  if (!urls.walkerPassAddUser) {
    throw new Error('Park API is not configured (VITE_PARK_API_BASE_URL)')
  }
  if (!userImage) throw new Error('Profile photo is required')

  const userName = String(form?.fullName || '').trim()
  const fatherOrHusbandName = String(form?.fatherName || '').trim()
  const resolvedParkId = String(parkId || '').trim()
  const masterId = String(passLocationMasterId ?? '').trim()
  if (!userName) throw new Error('Full name is required')
  if (!fatherOrHusbandName) throw new Error("Father / husband's name is required")
  if (!resolvedParkId) throw new Error('Park id is required')
  if (!masterId) throw new Error('Pass type is required')

  const body = new FormData()
  body.append('Gender', String(form?.gender || '').trim())
  body.append('PassLocationMasterId', masterId)
  body.append('ParkId', resolvedParkId)
  // API returns 500 if this is omitted, null, or empty.
  body.append('FatherOrHusbandName', fatherOrHusbandName)
  body.append('BookingDate', new Date().toISOString())
  // Must be present as a string; omitting the field returns 500.
  body.append('Occupation', String(form?.occupation || '').trim())
  body.append('MobileNumber', String(form?.mobile || '').trim())
  body.append('AadharCardNumber', String(form?.aadhaar || '').replace(/\s/g, ''))
  body.append('ResidentialAddress', String(form?.address || '').trim())
  body.append('BookingSource', 'WEB')
  // API returns 500 if this is omitted, null, or empty.
  body.append('UserName', userName)
  body.append('CityName', String(form?.city || '').trim())
  body.append('DateOfBirth', String(form?.dob || '').trim())
  body.append('UserImage', userImage, userImage.name || 'selfie.jpg')
  if (idCardImage) {
    body.append('IdCardImage', idCardImage, idCardImage.name || 'id-card.jpg')
  }

  let response
  try {
    response = await fetch(urls.walkerPassAddUser, {
      method: 'POST',
      headers: walkerPassAuthHeaders({ accept: 'application/json' }),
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
      data?.passUserDetailsId ||
      data?.PassUserDetailsId ||
      data?.passUserId ||
      data?.PassUserId ||
      data?.data?.passUserDetailsId ||
      data?.data?.PassUserDetailsId ||
      data?.data?.passUserId ||
      data?.data?.PassUserId ||
      data?.id ||
      null,
  }
}

function isIosDevice() {
  if (typeof navigator === 'undefined') return false
  return /iPad|iPhone|iPod/i.test(navigator.userAgent || '')
}

function paytmCheckoutJsUrl(mid, isStaging) {
  if (!mid) return ''
  const host = isStaging ? 'securegw-stage.paytm.in' : 'securegw.paytm.in'
  return `https://${host}/merchantpgpui/checkoutjs/merchants/${encodeURIComponent(mid)}.js`
}

function parseWalkerPaytmSession(data) {
  const nested =
    data?.data && typeof data.data === 'object'
      ? data.data
      : data?.body && typeof data.body === 'object'
        ? data.body
        : data || {}
  const mid = String(nested?.mid || nested?.MID || '').trim()
  const isStaging = Boolean(nested?.isStaging)
  return {
    orderId: String(nested?.orderId || nested?.OrderId || nested?.ORDERID || '').trim(),
    mid,
    txnToken: String(nested?.txnToken || nested?.txn_token || nested?.TxnToken || '').trim(),
    tokenType: String(nested?.tokenType || 'TXN_TOKEN').trim() || 'TXN_TOKEN',
    amount: String(nested?.amount || nested?.txnAmount || '').trim(),
    checkoutJsUrl:
      String(nested?.checkoutJsUrl || nested?.checkoutJSUrl || '').trim() ||
      paytmCheckoutJsUrl(mid, isStaging),
    callbackUrl: String(nested?.callbackUrl || '').trim(),
  }
}

/**
 * POST BotanicalWalkersPassWeb/Transaction
 * Creates the park order and returns the Paytm session (orderId + txnToken).
 */
export async function initiateWalkerPassPayment(
  {
    parkId,
    pass,
    passUserDetailsId,
    mobileNumber,
    paymentType = 'UPI',
  },
  { signal } = {},
) {
  if (!urls.walkerPassWebTransaction) {
    throw new Error('Park API is not configured (VITE_PARK_API_BASE_URL)')
  }

  const customerId = getWalkerPassCustomerId()
  if (!customerId) {
    throw new Error('Missing user_id — open Walker’s Pass with ?user_id=…&mbt=…')
  }

  const payAmount = toNumber(pass?.amount)
  if (!(payAmount > 0)) throw new Error('Pass amount is missing')

  const detailsId = Number(passUserDetailsId)
  if (!Number.isFinite(detailsId) || detailsId <= 0) {
    throw new Error('Pass registration id is missing')
  }

  const resolvedParkId = String(parkId || pass?.parkId || '').trim()
  const mobile = String(mobileNumber || '').trim()
  const bookingDate = new Date().toISOString()

  const payload = {
    amount: payAmount,
    customerId,
    passUserDetailsId: detailsId,
    parkId: resolvedParkId,
    departmentId: 0,
    bookingDate,
    bookingReqDTOs: {
      totalAmount: payAmount,
      userId: customerId,
      parkId: resolvedParkId,
      mobileModelNumber: WEB_MODEL,
      apkverion: WEB_APK_VERSION,
      transactionId: '',
      posOrderId: '',
      resultMessage: '',
      resultStatus: '',
      paymentMode: paymentType,
      bookingDate,
      bookingDetailsReqDTOs: [
        {
          quantity: 1,
          unitAmount: payAmount,
          facilityId: String(pass?.facilityId || ''),
          serviceId: String(pass?.serviceId || ''),
          serviceVarientId: String(pass?.passLocationMasterId ?? pass?.id ?? ''),
          qrcode: '',
          slotId: '',
          languageId: '',
          groupId: '',
        },
      ],
      mobileNumber: mobile,
      isPaymentFailed: false,
    },
    isIOS: isIosDevice(),
    paymentType,
    mobileNumber: mobile,
    mobileModelNumber: WEB_MODEL,
    apkverion: WEB_APK_VERSION,
  }

  const data = await PostRequest(urls.walkerPassWebTransaction, payload, {
    signal,
    headers: walkerPassAuthHeaders({ 'Content-Type': 'application/json' }),
  })

  const paytm = parseWalkerPaytmSession(data)
  if (!paytm.orderId) throw new Error('Payment orderId missing from initiate response')
  if (!paytm.txnToken || !paytm.checkoutJsUrl) {
    throw new Error('Paytm checkout fields missing from initiate response')
  }

  return {
    raw: data,
    ...paytm,
    amount: paytm.amount || String(payAmount),
  }
}

function normalizeWalkerOrderStatus(data) {
  const nested =
    data?.data && typeof data.data === 'object'
      ? data.data
      : data && typeof data === 'object'
        ? data
        : {}
  const resultInfo = nested?.body?.resultInfo || nested?.resultInfo || {}
  const resultStatus = String(
    nested?.resultStatus ||
      nested?.STATUS ||
      nested?.status ||
      nested?.paymentStatus ||
      resultInfo?.resultStatus ||
      '',
  )
    .trim()
    .toUpperCase()

  const passSource =
    nested?.passDetails && typeof nested.passDetails === 'object'
      ? nested.passDetails
      : nested?.viewPass && typeof nested.viewPass === 'object'
        ? nested.viewPass
        : nested
  const pass =
    passSource?.passUserDetailsId != null ||
    passSource?.PassUserDetailsId != null ||
    passSource?.userName ||
    passSource?.validTo
      ? normalizeWalkerViewPass(passSource)
      : null

  const isSuccess =
    ['TXN_SUCCESS', 'SUCCESS', 'S'].includes(resultStatus) || (!resultStatus && Boolean(pass))
  const isPending =
    !isSuccess && (!resultStatus || ['PENDING', 'TXN_PENDING', 'PENDING_STATUS'].includes(resultStatus))

  return {
    raw: data,
    orderId: String(nested?.orderId || nested?.OrderId || '').trim(),
    resultStatus,
    isSuccess,
    isPending,
    resultMsg: String(
      nested?.resultMsg || nested?.RESPMSG || resultInfo?.resultMsg || data?.message || '',
    ).trim(),
    txnId: nested?.txnId != null ? String(nested.txnId) : null,
    passUserDetailsId: String(
      pass?.passUserDetailsId || nested?.passUserDetailsId || nested?.PassUserDetailsId || '',
    ).trim(),
    pass,
  }
}

/**
 * POST BotanicalWalkersPassWeb/OrderStatusCall/{orderId}?Apkverion=&MobileModelNumber=
 * No body. Confirms Paytm status server-side and returns the issued pass.
 */
export async function fetchWalkerPassOrderStatus(orderId, { signal } = {}) {
  if (!urls.walkerPassWebOrderStatus) {
    throw new Error('Park API is not configured (VITE_PARK_API_BASE_URL)')
  }
  const id = String(orderId || '').trim()
  if (!id) throw new Error('Missing orderId')

  const qs = new URLSearchParams({ Apkverion: WEB_APK_VERSION, MobileModelNumber: WEB_MODEL })
  const data = await PostRequest(
    `${urls.walkerPassWebOrderStatus}/${encodeURIComponent(id)}?${qs.toString()}`,
    {},
    { signal, noBody: true, headers: walkerPassAuthHeaders() },
  )
  return normalizeWalkerOrderStatus(data)
}

/** Poll OrderStatusCall until the payment leaves PENDING. */
export async function pollWalkerPassOrderStatus(
  orderId,
  {
    signal,
    intervalMs = ORDER_STATUS_POLL_MS,
    maxAttempts = ORDER_STATUS_MAX_ATTEMPTS,
    onTick,
  } = {},
) {
  let last = null
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    if (signal?.aborted) {
      const err = new Error('Aborted')
      err.name = 'AbortError'
      throw err
    }
    last = await fetchWalkerPassOrderStatus(orderId, { signal })
    onTick?.(last, attempt)
    if (!last.isPending) return last
    await new Promise((resolve) => setTimeout(resolve, intervalMs))
  }
  return last
}

/**
 * Apply flow: AddPassUserDetails → BotanicalWalkersPassWeb/Transaction.
 * Result is stored as the pending payment for `/walker-pass/payment`.
 */
export async function submitWalkerPassApplication(
  {
    parkId,
    pass,
    form,
    userImage,
    idCardImage,
  },
  { signal } = {},
) {
  const registered = await addWalkerPassUserDetails(
    {
      parkId,
      passLocationMasterId: pass?.passLocationMasterId ?? pass?.id,
      form,
      userImage,
      idCardImage,
    },
    { signal },
  )
  const passUserId = registered.passUserId
  if (!passUserId) {
    throw new Error('Could not register pass holder — passUserDetailsId missing')
  }

  const mobile = String(form?.mobile || '').trim()
  const payment = await initiateWalkerPassPayment(
    {
      parkId,
      pass,
      passUserDetailsId: passUserId,
      mobileNumber: mobile,
    },
    { signal },
  )

  const result = {
    parkId,
    passId: String(pass?.id || ''),
    passName: pass?.name || '',
    amount: pass?.amount,
    passUserId,
    orderId: payment.orderId,
    holderName: String(form?.fullName || '').trim(),
    mobile,
    photoUrl: userImage ? URL.createObjectURL(userImage) : '',
  }
  rememberWalkerApplyResult(result)
  rememberPendingWalkerPassPayment({
    ...result,
    txnToken: payment.txnToken,
    tokenType: payment.tokenType,
    checkoutJsUrl: payment.checkoutJsUrl,
    paytmAmount: payment.amount,
  })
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
