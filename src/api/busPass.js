import { busPassDistrictId, urls } from './config'
import { GetRequest, PostRequest } from './client'
import { getUserContext, resolveEntryUserId } from '../lib/userContext'

const SELECTED_PASS_KEY = 'mt:bus-pass:selected'
const OWNED_PASS_KEY = 'mt:bus-pass:owned'
const PENDING_PAYMENT_KEY = 'mt:bus-pass:pending-payment'
const LAST_ISSUED_KEY = 'mt:bus-pass:last-issued'
const APPLICATION_DRAFT_KEY = 'mt:bus-pass:application-draft'
const ORDER_STATUS_POLL_MS = 5000
const ORDER_STATUS_MAX_ATTEMPTS = 60

/** Eligibility API uses Basic auth (from TGSRTC Bus Pass guide). */
const ELIGIBILITY_BASIC =
  import.meta.env.VITE_BUS_PASS_ELIGIBILITY_BASIC ||
  'aGFwcGVuaW5nOlBhc3N3b3JkQDEyMw=='

function titleCasePassName(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/\b[a-z]/g, (ch) => ch.toUpperCase())
    .replace(/\bA\/C\b/gi, 'A/C')
    .replace(/\bAc\b/g, 'AC')
}

function toNumber(value) {
  const n = Number(String(value ?? '').replace(/,/g, ''))
  return Number.isFinite(n) ? n : 0
}

function formatInr(amount) {
  return `₹${toNumber(amount).toLocaleString('en-IN')}`
}

/** MeeTicket login JWT from WebView `?mbt=` (stored as metroBearerToken). */
export function getBusPassBearerToken() {
  return String(getUserContext()?.metroBearerToken || '').trim()
}

export function busPassAuthHeaders(extra = {}) {
  const token = getBusPassBearerToken()
  if (!token) {
    throw new Error('Missing mbt — open Bus Pass with ?mbt=<token> in the URL')
  }
  return {
    accept: '*/*',
    Authorization: `Bearer ${token}`,
    ...extra,
  }
}

export function rememberSelectedPass(pass) {
  if (typeof sessionStorage === 'undefined' || !pass?.id) return
  sessionStorage.setItem(SELECTED_PASS_KEY, JSON.stringify(pass))
}

export function readSelectedPass(passId) {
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

function normalizePassType(item) {
  const id = String(item?.pass_id ?? item?.passId ?? '').trim()
  if (!id) return null
  return {
    id,
    name: titleCasePassName(item?.pass_name || item?.passName || 'Bus Pass'),
    image: String(item?.image || '').trim(),
    colorCode: String(item?.colorCode || '#060496').trim() || '#060496',
    isCgg: Boolean(item?.isCgg),
    isRouteBased: Boolean(item?.isRouteBased),
  }
}

/**
 * GET v1/API/GetPassTypesByDistrict?distId=
 * Requires `mbt` from entry URL (Bearer).
 */
export async function fetchPassTypesByDistrict(
  distId = busPassDistrictId,
  { signal } = {},
) {
  if (!urls.busPassTypesByDistrict) {
    throw new Error('Bus Pass API is not configured (VITE_BUS_PASS_BASE_URL)')
  }

  const data = await GetRequest(
    urls.busPassTypesByDistrict,
    { distId },
    { signal, headers: busPassAuthHeaders() },
  )

  const list = Array.isArray(data?.passTypesList)
    ? data.passTypesList
    : Array.isArray(data)
      ? data
      : []

  return list.map(normalizePassType).filter(Boolean)
}

/**
 * GET v1/BusPassType/GetAllPassDescriptions?passTypeId=
 */
export async function fetchPassDescriptions(passTypeId, { signal } = {}) {
  if (!urls.busPassDescriptions) {
    throw new Error('Bus Pass API is not configured (VITE_BUS_PASS_BASE_URL)')
  }

  const data = await GetRequest(
    urls.busPassDescriptions,
    { passTypeId },
    { signal, headers: busPassAuthHeaders() },
  )

  const lines = Array.isArray(data?.descriptionLines)
    ? data.descriptionLines.map((line) => String(line || '').trim()).filter(Boolean)
    : []

  return {
    passTypeId: String(data?.passTypeId || passTypeId || ''),
    passTypeName: titleCasePassName(data?.passTypeName || ''),
    descriptionLines: lines,
    raw: data,
  }
}

/**
 * GET v1/API/GetPassAmount?passType=
 * Handles monthly (snake_case totals) and T24 (camelCase + subTypes).
 */
export async function fetchPassAmount(passType, { signal } = {}) {
  if (!urls.busPassAmount) {
    throw new Error('Bus Pass API is not configured (VITE_BUS_PASS_BASE_URL)')
  }

  const data = await GetRequest(
    urls.busPassAmount,
    { passType },
    { signal, headers: busPassAuthHeaders() },
  )

  const payload = data?.data && typeof data.data === 'object' ? data.data : data
  const subTypes = Array.isArray(payload?.subTypes)
    ? payload.subTypes.map((row) => ({
        id: String(row?.passSubTypeId || row?.id || ''),
        name: String(row?.passSubTypeName || row?.name || ''),
        description: String(row?.passSubTypeDescription || row?.description || ''),
        validityInDays: toNumber(row?.validityInDays),
        price: toNumber(row?.price),
        priceLabel: formatInr(row?.price),
      }))
    : []

  const passAmount = toNumber(payload?.pass_amount ?? payload?.passAmount)
  const idCharges = toNumber(payload?.id_charges ?? payload?.idCharges)
  const gstAmount = toNumber(payload?.gst_amount ?? payload?.gstAmount)
  const serviceCharges = toNumber(payload?.service_charges ?? payload?.serviceCharges)
  const summed = passAmount + idCharges + gstAmount + serviceCharges
  const subTypePrices = subTypes.map((row) => row.price).filter((n) => n > 0)
  const subTypeFallback = subTypePrices.length ? Math.min(...subTypePrices) : 0

  // Prefer explicit total; else sum of charges; else cheapest subType (T24).
  let totalAmount = toNumber(payload?.total_amount ?? payload?.totalAmount)
  if (!(totalAmount > 0) && summed > 0) totalAmount = summed
  if (!(totalAmount > 0) && subTypeFallback > 0) totalAmount = subTypeFallback

  return {
    passAmount: passAmount > 0 ? passAmount : totalAmount,
    idCharges,
    gstAmount,
    serviceCharges,
    totalAmount,
    passAmountLabel: formatInr(passAmount > 0 ? passAmount : totalAmount),
    totalAmountLabel: formatInr(totalAmount),
    subTypes,
    raw: data,
  }
}

/**
 * Auto fare quota from age + gender (user does not pick):
 * - age ≤ 12 → Child
 * - age ≥ 60 → Senior Citizen
 * - else     → Men / Women from gender
 */
export function pickPassSubTypeByAgeGender(subTypes = [], { age, gender } = {}) {
  const list = Array.isArray(subTypes) ? subTypes.filter((row) => row?.price > 0) : []
  if (!list.length) return null

  const findBy = (...patterns) =>
    list.find((row) => patterns.some((re) => re.test(String(row.name || ''))))

  // Empty age is Number('') === 0; keep gender fare until a real age is entered.
  const rawAge = String(age ?? '').trim()
  const n = Number(rawAge)
  const hasAge = rawAge !== '' && Number.isFinite(n) && n > 0
  if (hasAge && n <= 12) {
    return findBy(/\bchild\b/i) || list[0]
  }
  if (hasAge && n >= 60) {
    return findBy(/\bsenior\b/i, /\bcitizen\b/i) || list[0]
  }

  const g = String(gender || '').trim().toLowerCase()
  if (g === 'female' || g === 'f' || g === 'woman' || g === 'women') {
    return findBy(/\bwomen\b/i, /\bwoman\b/i, /\bfemale\b/i) || list[0]
  }
  return findBy(/\bmen\b/i, /\bmale\b/i, /\bman\b/i) || list[0]
}

/** @deprecated use pickPassSubTypeByAgeGender — kept for details default preview */
export function pickDefaultPassSubType(subTypes = []) {
  return pickPassSubTypeByAgeGender(subTypes, { age: 30, gender: 'Male' })
}

/**
 * POST v1/API/CheckPassTypeEligibility
 * Uses Basic auth per API guide.
 */
export async function checkPassTypeEligibility(passTypeId, { signal } = {}) {
  if (!urls.busPassEligibility) {
    throw new Error('Bus Pass API is not configured (VITE_BUS_PASS_BASE_URL)')
  }

  const userId = resolveEntryUserId()
  if (!userId) {
    throw new Error('Missing user_id — open Bus Pass with ?user_id=…&mbt=…')
  }

  const data = await PostRequest(
    urls.busPassEligibility,
    { userId, passTypeId: String(passTypeId) },
    {
      signal,
      headers: {
        accept: '*/*',
        Authorization: `Basic ${ELIGIBILITY_BASIC}`,
      },
    },
  )

  const body = data?.Data || data?.data || data || {}
  const eligibleFlag = body?.IsEligible ?? body?.isEligible
  const eligible =
    typeof eligibleFlag === 'boolean'
      ? eligibleFlag
      : String(data?.MessageType || data?.messageType || '').toUpperCase() === 'SUCCESS'

  return {
    eligible,
    message: String(data?.Message || data?.message || body?.Reason || '').trim(),
    raw: data,
  }
}

/** Details screen bundle: eligibility + descriptions + amount (+ cached list card). */
export async function loadPassDetails(passTypeId, { signal } = {}) {
  const cached = readSelectedPass(passTypeId)
  const [eligibility, descriptions, amount] = await Promise.all([
    checkPassTypeEligibility(passTypeId, { signal }),
    fetchPassDescriptions(passTypeId, { signal }),
    fetchPassAmount(passTypeId, { signal }),
  ])

  return {
    pass: {
      id: String(passTypeId),
      name:
        descriptions.passTypeName ||
        cached?.name ||
        titleCasePassName(String(passTypeId)),
      image: cached?.image || '',
      colorCode: cached?.colorCode || '#27544c',
      isCgg: Boolean(cached?.isCgg),
      isRouteBased: Boolean(cached?.isRouteBased),
    },
    eligibility,
    descriptions,
    amount,
  }
}

/** GET v1/API/GetAesKey — native decrypt helper (optional for Web initiate). */
export async function fetchAesKey({ signal } = {}) {
  if (!urls.busPassAesKey) {
    throw new Error('Bus Pass API is not configured (VITE_BUS_PASS_BASE_URL)')
  }
  // GetAesKey has no query string — call with empty payload.
  const data = await GetRequest(
    `${urls.busPassAesKey}?`,
    {},
    { signal, headers: busPassAuthHeaders() },
  )
  const key = String(data?.aesKey || data?.AesKey || data?.data?.aesKey || '').trim()
  if (!key) throw new Error('AES key missing from GetAesKey response')
  return { aesKey: key, raw: data }
}

/**
 * Read a photo File as `data:image/…;base64,…` for BookingRequestjson.profileImgUrl.
 */
export function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    if (!file) {
      reject(new Error('Photo file is required'))
      return
    }
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error('Could not read photo'))
    reader.readAsDataURL(file)
  })
}

export function rememberBusPassApplicationDraft(payload) {
  if (typeof sessionStorage === 'undefined' || !payload) return
  sessionStorage.setItem(APPLICATION_DRAFT_KEY, JSON.stringify({ ...payload, at: Date.now() }))
}

export function readBusPassApplicationDraft(passTypeId) {
  if (typeof sessionStorage === 'undefined') return null
  try {
    const raw = sessionStorage.getItem(APPLICATION_DRAFT_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (passTypeId && String(parsed?.passTypeId) !== String(passTypeId)) return null
    return parsed
  } catch {
    return null
  }
}

export function clearBusPassApplicationDraft() {
  if (typeof sessionStorage === 'undefined') return
  sessionStorage.removeItem(APPLICATION_DRAFT_KEY)
}

export function dataUrlToFile(dataUrl, filename = 'photo.jpg') {
  const raw = String(dataUrl || '')
  const comma = raw.indexOf(',')
  if (comma < 0) throw new Error('Photo data is missing')
  const meta = raw.slice(0, comma)
  const data = raw.slice(comma + 1)
  const mime = /data:(.*?);/.exec(meta)?.[1] || 'image/jpeg'
  const binary = atob(data)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return new File([bytes], filename, { type: mime })
}

export function rememberPendingBusPassPayment(payload) {
  if (typeof sessionStorage === 'undefined' || !payload) return
  sessionStorage.setItem(PENDING_PAYMENT_KEY, JSON.stringify({ ...payload, at: Date.now() }))
}

export function readPendingBusPassPayment() {
  if (typeof sessionStorage === 'undefined') return null
  try {
    const raw = sessionStorage.getItem(PENDING_PAYMENT_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function clearPendingBusPassPayment() {
  if (typeof sessionStorage === 'undefined') return
  sessionStorage.removeItem(PENDING_PAYMENT_KEY)
}

export function rememberIssuedBusPass(payload) {
  if (typeof sessionStorage === 'undefined' || !payload) return
  sessionStorage.setItem(LAST_ISSUED_KEY, JSON.stringify({ ...payload, at: Date.now() }))
}

export function readIssuedBusPass() {
  if (typeof sessionStorage === 'undefined') return null
  try {
    const raw = sessionStorage.getItem(LAST_ISSUED_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

/** New-pass BookingRequestjson (Web iframe checkout) — full Swagger shape. */
function buildWebBookingRequest(form, { userId, passTypeId, profileImgUrl }) {
  const id = String(passTypeId || '').trim()
  return {
    employeeName: String(form.fullName || '').trim(),
    employeeFname: String(form.fatherName || '').trim(),
    employeeDob: String(form.dob || '').trim(),
    employeeGender: String(form.gender || '').trim(),
    employeeAadharno: String(form.aadhar || '').trim(),
    employeeCellno: String(form.mobile || '').trim(),
    applicantEmail:
      String(form.email || '').trim() || 'noreply@meeticket.telangana.gov.in',
    applicantAddress: String(form.address || '').trim(),
    employeeResaddDistId: 0,
    employeeResaddMandalId: 0,
    employeeResaddVillageId: 0,
    employeeResaddCityId: 0,
    employeeResaddPincode: String(form.pincode || '').trim(),
    passtypeId: id,
    paymentMode: '',
    paymentGateway: '',
    createdBy: '',
    updatedBy: '',
    status: '',
    userId: String(userId || '').trim(),
    orderId: '',
    fromDistId: 0,
    toDistId: 0,
    fromPlaceId: 0,
    toPlaceId: 0,
    routeId: '',
    profileImgUrl:
      String(profileImgUrl || form.photoDataUrl || '').trim() ||
      'https://meeticket.telangana.gov.in/placeholder.jpg',
  }
}

function parsePaytmSession(nested = {}) {
  return {
    orderId: String(nested?.orderId || nested?.OrderId || '').trim(),
    mid: String(nested?.mid || nested?.MID || '').trim(),
    txnToken: String(nested?.txnToken || nested?.txn_token || '').trim(),
    tokenType: String(nested?.tokenType || 'TXN_TOKEN').trim() || 'TXN_TOKEN',
    txnAmount: String(nested?.txnAmount || nested?.amount || '').trim(),
    amount: String(nested?.amount || nested?.txnAmount || '').trim(),
    checkoutJsUrl: String(nested?.checkoutJsUrl || nested?.checkoutJSUrl || '').trim(),
    currency: String(nested?.currency || 'INR').trim(),
    callbackUrl: String(nested?.callbackUrl || '').trim(),
    isStaging: Boolean(nested?.isStaging),
    txnDate: String(nested?.txnDate || '').trim(),
  }
}

/**
 * POST v1/RTCDashboard/IntiateTransactionforCardCGGWeb
 * Starts Paytm iframe checkout. Spelling Intiate is intentional (server).
 */
export async function initiatePassPayment(
  {
    passTypeId,
    passTypeName,
    amount,
    form,
    paymentType = 'UPI',
    photoFile,
    renewal,
  },
  { signal } = {},
) {
  if (!urls.busPassInitiatePayment) {
    throw new Error('Bus Pass API is not configured (VITE_BUS_PASS_BASE_URL)')
  }

  const user = getUserContext() || {}
  const userId = resolveEntryUserId(user.userId)
  const mobileNumber = String(form?.mobile || user.mobile || '').trim()
  if (!userId) throw new Error('Missing user_id — open Bus Pass with ?user_id=…&mbt=…')
  if (!mobileNumber) throw new Error('Mobile number is required')
  if (!passTypeId) throw new Error('Pass type is required')

  const payAmount = toNumber(amount)
  if (!(payAmount > 0)) throw new Error('Pass amount is missing')

  const isRenewal = Boolean(renewal?.IdNo || renewal?.TicketNo || renewal?.OldApplicationNo)

  let profileImgUrl = String(form?.photoDataUrl || '').trim()
  if (!isRenewal) {
    if (!profileImgUrl && photoFile) {
      profileImgUrl = await fileToDataUrl(photoFile)
    }
    if (!profileImgUrl) throw new Error('Profile photo is required')
  }

  const payload = {
    amount: payAmount,
    customerId: userId,
    paymentType,
    MobileNumber: mobileNumber,
    UserId: userId,
    PassTypeId: String(passTypeId),
    PassTypeName: String(passTypeName || titleCasePassName(passTypeId)),
    referenceNo: '',
  }

  if (isRenewal) {
    payload.RenewalRequestjson = {
      IdNo: String(renewal.IdNo || '').trim(),
      TicketNo: String(renewal.TicketNo || '').trim(),
      OldApplicationNo: String(renewal.OldApplicationNo || '').trim(),
      UserId: userId,
      PassTypeId: String(passTypeId),
    }
  } else {
    payload.BookingRequestjson = buildWebBookingRequest(form, {
      userId,
      passTypeId,
      profileImgUrl,
    })
  }

  // CGGWeb initiate matches Swagger Try-it: accept + Content-Type only.
  // Sending Bearer returns an empty HTTP 400 from this host.
  const data = await PostRequest(urls.busPassInitiatePayment, payload, {
    signal,
    headers: {
      accept: '*/*',
      'Content-Type': 'application/json; ver=1.0',
    },
  })

  const nested = data?.data && typeof data.data === 'object' ? data.data : data
  const paytm = parsePaytmSession(nested)
  if (!paytm.orderId) throw new Error('Payment orderId missing from initiate response')
  if (!paytm.txnToken || !paytm.checkoutJsUrl) {
    throw new Error('Paytm checkout fields missing from initiate response')
  }

  return {
    raw: data,
    ...paytm,
    amount: paytm.amount || String(payAmount),
    profileImgUrl,
    isRenewal,
  }
}

/**
 * POST /v1/RTCDashboard/SaveCardPaymentTransactionsWeb
 * Call when iframe returns success, failure, or close.
 */
export async function saveCardPaymentTransactionsWeb(
  { orderId, responseJson, cardType = '', userId } = {},
  { signal } = {},
) {
  if (!urls.busPassSaveCardPaymentWeb) {
    throw new Error('Bus Pass API is not configured (VITE_BUS_PASS_BASE_URL)')
  }
  const uid = resolveEntryUserId(userId)
  const oid = String(orderId || '').trim()
  if (!oid) throw new Error('Missing OrderId')
  if (!uid) throw new Error('Missing UserId')

  const responseJsonStr =
    typeof responseJson === 'string'
      ? responseJson
      : JSON.stringify(responseJson ?? {})

  return PostRequest(
    urls.busPassSaveCardPaymentWeb,
    {
      OrderId: oid,
      ResponseJson: responseJsonStr,
      CardType: String(cardType || ''),
      UserId: uid,
    },
    {
      signal,
      headers: {
        ...busPassAuthHeaders({ 'x-meesewa-version': '5.1' }),
        'Content-Type': 'application/json; ver=1.0',
      },
    },
  )
}

/**
 * POST /v1/RTCDashboard/OrderStatusCallWeb/{orderId}
 * No body — order id in URL.
 */
export async function fetchBusPassOrderStatusWeb(orderId, { signal } = {}) {
  if (!urls.busPassOrderStatusWeb) {
    throw new Error('Bus Pass API is not configured (VITE_BUS_PASS_BASE_URL)')
  }
  const id = String(orderId || '').trim()
  if (!id) throw new Error('Missing orderId')

  return PostRequest(
    `${urls.busPassOrderStatusWeb}/${encodeURIComponent(id)}`,
    {},
    {
      signal,
      noBody: true,
      headers: busPassAuthHeaders({ 'x-meesewa-version': '5.1' }),
    },
  )
}

function normalizeOrderStatus(data) {
  const nested = data?.data && typeof data.data === 'object' ? data.data : data
  const resultStatus = String(
    nested?.resultStatus || nested?.STATUS || nested?.status || '',
  )
    .trim()
    .toUpperCase()
  return {
    raw: data,
    orderId: String(nested?.orderId || '').trim(),
    resultStatus,
    resultCode: String(nested?.resultCode || nested?.RESPCODE || '').trim(),
    resultMsg: String(nested?.resultMsg || nested?.RESPMSG || data?.message || '').trim(),
    txnId: nested?.txnId != null ? String(nested.txnId) : null,
    txnAmount: nested?.txnAmount != null ? String(nested.txnAmount) : null,
    paymentMode: nested?.paymentMode != null ? String(nested.paymentMode) : null,
  }
}

/**
 * Poll OrderStatusCallWeb every 5s until not PENDING.
 */
export async function pollBusPassOrderStatusWeb(
  orderId,
  {
    signal,
    intervalMs = ORDER_STATUS_POLL_MS,
    maxAttempts = ORDER_STATUS_MAX_ATTEMPTS,
    onTick,
  } = {},
) {
  let attempt = 0
  while (attempt < maxAttempts) {
    if (signal?.aborted) {
      const err = new Error('Aborted')
      err.name = 'AbortError'
      throw err
    }
    attempt += 1
    const data = await fetchBusPassOrderStatusWeb(orderId, { signal })
    const status = normalizeOrderStatus(data)
    onTick?.(status, attempt)
    if (status.resultStatus && status.resultStatus !== 'PENDING') {
      return status
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs))
  }
  throw new Error('Payment status still pending — try again')
}

/**
 * POST /v1/API/InsertGeneralPassData — save new pass after TXN_SUCCESS.
 */
export async function insertGeneralPassData(
  { form, passTypeId, orderId, profileImgUrl } = {},
  { signal } = {},
) {
  if (!urls.busPassInsertGeneral) {
    throw new Error('Bus Pass API is not configured (VITE_BUS_PASS_BASE_URL)')
  }
  const userId = resolveEntryUserId()
  if (!userId) throw new Error('Missing user_id')

  const payload = {
    UserId: userId,
    EmployeeName: String(form?.fullName || '').trim(),
    EmployeeFname: String(form?.fatherName || '').trim(),
    EmployeeDob: String(form?.dob || '').trim(),
    EmployeeGender: String(form?.gender || '').trim(),
    EmployeeAadharno: String(form?.aadhar || '').trim(),
    EmployeeCellno: String(form?.mobile || '').trim(),
    ApplicantEmail:
      String(form?.email || '').trim() || 'noreply@meeticket.telangana.gov.in',
    ApplicantAddress: String(form?.address || '').trim(),
    EmployeeResaddPincode: String(form?.pincode || '').trim(),
    PassTypeId: String(passTypeId),
    BpOrderId: String(orderId || '').trim(),
    TransactionType: 'NEW',
    IsRenewal: false,
    IsPassGenerated: false,
    IsPassRegenerated: false,
    EmployeePhotoDoc: String(profileImgUrl || form?.photoDataUrl || '').trim(),
  }

  return PostRequest(urls.busPassInsertGeneral, payload, {
    signal,
    headers: {
      ...busPassAuthHeaders({ 'x-meesewa-version': '5.1' }),
      'Content-Type': 'application/json',
    },
  })
}

/**
 * POST /v1/API/RenewalInitiate — after TXN_SUCCESS for renewal.
 */
export async function initiateBusPassRenewal(renewal, { signal } = {}) {
  if (!urls.busPassRenewalInitiate) {
    throw new Error('Bus Pass API is not configured (VITE_BUS_PASS_BASE_URL)')
  }
  return PostRequest(urls.busPassRenewalInitiate, renewal || {}, {
    signal,
    headers: {
      ...busPassAuthHeaders({ 'x-meesewa-version': '5.1' }),
      'Content-Type': 'application/json',
    },
  })
}

/**
 * GET /v1/API/GetTicketDetailsForWeb?passId=
 * Success / digital ticket for Web.
 */
export async function fetchTicketDetailsForWeb(passId, { signal } = {}) {
  if (!urls.busPassTicketDetailsForWeb) {
    throw new Error('Bus Pass API is not configured (VITE_BUS_PASS_BASE_URL)')
  }
  return GetRequest(
    urls.busPassTicketDetailsForWeb,
    { passId },
    { signal, headers: busPassAuthHeaders({ 'x-meesewa-version': '5.1' }) },
  )
}

/**
 * GET /v1/API/ViewTicket?passId=&ticketNo=&idNo=
 */
export async function viewBusPassTicket(
  { passId, ticketNo, idNo } = {},
  { signal } = {},
) {
  if (!urls.busPassViewTicket) {
    throw new Error('Bus Pass API is not configured (VITE_BUS_PASS_BASE_URL)')
  }
  return GetRequest(
    urls.busPassViewTicket,
    { passId, ticketNo, idNo },
    { signal, headers: busPassAuthHeaders({ 'x-meesewa-version': '5.1' }) },
  )
}

/**
 * GET /v1/API/GetPassDetailsByPassId?passId=&userId=
 */
export async function fetchPassDetailsByPassId(
  { passId, userId } = {},
  { signal } = {},
) {
  if (!urls.busPassDetailsByPassId) {
    throw new Error('Bus Pass API is not configured (VITE_BUS_PASS_BASE_URL)')
  }
  const uid = resolveEntryUserId(userId)
  return GetRequest(
    urls.busPassDetailsByPassId,
    { passId, userId: uid },
    { signal, headers: busPassAuthHeaders({ 'x-meesewa-version': '5.1' }) },
  )
}

/**
 * GET /v1/API/GetTicketAndPassDetailsById?id=&userId=
 */
export async function fetchTicketAndPassDetailsById(
  { id, userId } = {},
  { signal } = {},
) {
  if (!urls.busPassTicketAndPassById) {
    throw new Error('Bus Pass API is not configured (VITE_BUS_PASS_BASE_URL)')
  }
  const uid = resolveEntryUserId(userId)
  return GetRequest(
    urls.busPassTicketAndPassById,
    { id, userId: uid },
    { signal, headers: busPassAuthHeaders({ 'x-meesewa-version': '5.1' }) },
  )
}

export function rememberOwnedPass(pass) {
  if (typeof sessionStorage === 'undefined' || !pass?.id) return
  sessionStorage.setItem(OWNED_PASS_KEY, JSON.stringify(pass))
}

export function readOwnedPass(passId) {
  if (typeof sessionStorage === 'undefined') return null
  try {
    const raw = sessionStorage.getItem(OWNED_PASS_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (passId && String(parsed?.id) !== String(passId)) return null
    return parsed
  } catch {
    return null
  }
}

function pickField(obj, keys, fallback = '') {
  for (const key of keys) {
    const value = obj?.[key]
    if (value != null && String(value).trim() !== '') return value
  }
  return fallback
}

function parseDateMaybe(value) {
  if (!value) return null
  const raw = String(value).trim()
  const direct = Date.parse(raw)
  if (!Number.isNaN(direct)) return new Date(direct)
  // dd-MMM-yyyy / dd-MM-yyyy
  const m = raw.match(/^(\d{1,2})[-/]([A-Za-z]{3}|\d{1,2})[-/](\d{2,4})$/)
  if (!m) return null
  const day = Number(m[1])
  const year = Number(m[3].length === 2 ? `20${m[3]}` : m[3])
  let month
  if (/^\d+$/.test(m[2])) month = Number(m[2]) - 1
  else {
    const months = {
      jan: 0,
      feb: 1,
      mar: 2,
      apr: 3,
      may: 4,
      jun: 5,
      jul: 6,
      aug: 7,
      sep: 8,
      oct: 9,
      nov: 10,
      dec: 11,
    }
    month = months[m[2].slice(0, 3).toLowerCase()]
  }
  if (month == null || Number.isNaN(day) || Number.isNaN(year)) return null
  return new Date(year, month, day)
}

function isExpiredPass(item) {
  const status = String(
    pickField(item, ['status', 'passStatus', 'Status', 'PassStatus'], ''),
  ).toLowerCase()
  if (status.includes('expir') || status.includes('inactive') || status === 'lapsed') {
    return true
  }
  if (status.includes('active') || status.includes('valid')) return false
  const end = parseDateMaybe(
    pickField(item, ['validTo', 'ValidTo', 'expiryDate', 'ExpiryDate', 'toDate', 'validUpto'], ''),
  )
  if (!end) return false
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return end < today
}

function normalizeOwnedPass(item, index = 0) {
  if (!item || typeof item !== 'object') return null
  const id = String(
    pickField(
      item,
      ['id', 'passId', 'PassId', 'applicationNo', 'ApplicationNo', 'ticketNo', 'TicketNo'],
      `pass-${index}`,
    ),
  ).trim()
  const passTypeId = String(
    pickField(item, ['passTypeId', 'passtypeId', 'PassTypeId', 'pass_id', 'passIdType'], ''),
  ).trim()
  const ticketNo = String(
    pickField(item, ['ticketNo', 'TicketNo', 'ticketNumber', 'TicketNumber'], '—'),
  ).trim()
  const idNo = String(
    pickField(item, ['idNo', 'IdNo', 'passIdNo', 'PassIdNo', 'idCardNo'], ''),
  ).trim()
  const applicationNo = String(
    pickField(
      item,
      ['applicationNo', 'ApplicationNo', 'oldApplicationNo', 'OldApplicationNo'],
      '',
    ),
  ).trim()
  const orderId = String(
    pickField(
      item,
      ['bpOrderId', 'BpOrderId', 'orderId', 'OrderId', 'paymentOrderId', 'PaymentOrderId'],
      '',
    ),
  ).trim()
  const expired = isExpiredPass(item)
  const amount = toNumber(
    pickField(item, ['amount', 'Amount', 'passAmount', 'totalAmount', 'renewAmount'], 0),
  )
  return {
    id,
    passTypeId,
    orderId,
    name: titleCasePassName(
      pickField(item, ['passName', 'passTypeName', 'PassTypeName', 'name'], 'Bus Pass'),
    ),
    image: String(pickField(item, ['image', 'passImage', 'Image', 'profileImgUrl', 'photoUrl'], '')).trim(),
    colorCode: String(pickField(item, ['colorCode', 'ColorCode'], '#060496')).trim() || '#060496',
    ticketNo,
    idNo: idNo || ticketNo,
    applicationNo: applicationNo || id,
    holderName: String(
      pickField(item, ['employeeName', 'EmployeeName', 'holderName', 'passengerName', 'name'], 'Pass Holder'),
    ).trim(),
    mobile: String(
      pickField(item, ['employeeCellno', 'mobile', 'MobileNumber', 'phone'], ''),
    ).trim(),
    gender: String(pickField(item, ['employeeGender', 'gender', 'Gender'], '')).trim(),
    age: String(pickField(item, ['age', 'Age'], '')).trim(),
    address: String(
      pickField(item, ['applicantAddress', 'address', 'Address'], ''),
    ).trim(),
    validFrom: String(
      pickField(item, ['validFrom', 'ValidFrom', 'fromDate', 'issueDate', 'issuedOn'], '—'),
    ).trim(),
    validTo: String(
      pickField(item, ['validTo', 'ValidTo', 'expiryDate', 'ExpiryDate', 'toDate', 'validUpto'], '—'),
    ).trim(),
    issuedOn: String(
      pickField(item, ['issuedOn', 'issueDate', 'createdOn', 'CreatedOn'], '—'),
    ).trim(),
    amount,
    status: expired ? 'expired' : 'active',
    raw: item,
  }
}

/** Pull pass id from InsertGeneralPassData / RenewalInitiate response. */
export function pickPassIdFromIssueResponse(raw) {
  if (!raw || typeof raw !== 'object') return ''
  const nested = raw.data && typeof raw.data === 'object' ? raw.data : raw.Data || raw
  return String(
    pickField(
      nested,
      ['passId', 'PassId', 'id', 'Id', 'applicationNo', 'ApplicationNo', 'ticketNo', 'TicketNo'],
      '',
    ),
  ).trim()
}

function ticketFromDetailsPayload(data, fallbackPassId = '') {
  const nested = data?.data && typeof data.data === 'object' ? data.data : data
  if (!nested || typeof nested !== 'object') return null
  return normalizeOwnedPass(
    {
      ...nested,
      passId: pickField(nested, ['passId', 'PassId', 'id'], fallbackPassId),
    },
    0,
  )
}

/**
 * Success page loader (bus-ticket style): order id in URL → fetch order + ticket.
 * Resolves pass via history (BpOrderId) or passId hint, then GetTicketDetailsForWeb.
 */
export async function loadBusPassSuccessByOrder(
  orderId,
  { signal, passIdHint = '' } = {},
) {
  const oid = String(orderId || '').trim()
  if (!oid) throw new Error('Missing order id')

  let orderStatus = null
  try {
    orderStatus = normalizeOrderStatus(
      await fetchBusPassOrderStatusWeb(oid, { signal }),
    )
  } catch {
    orderStatus = null
  }

  let passId = String(passIdHint || '').trim()
  let historyPass = null

  try {
    const { passes } = await fetchUserPassHistory({ signal })
    historyPass =
      passes.find(
        (row) => String(row.orderId || '').toLowerCase() === oid.toLowerCase(),
      ) || null
    if (!passId && historyPass?.id) passId = historyPass.id
  } catch {
    historyPass = null
  }

  let ticketPass = null
  if (passId) {
    try {
      const ticketRaw = await fetchTicketDetailsForWeb(passId, { signal })
      ticketPass = ticketFromDetailsPayload(ticketRaw, passId)
    } catch {
      ticketPass = null
    }
    if (!ticketPass) {
      try {
        const byId = await fetchTicketAndPassDetailsById({ id: passId }, { signal })
        ticketPass = ticketFromDetailsPayload(byId, passId)
      } catch {
        ticketPass = null
      }
    }
  }

  const pass = ticketPass || historyPass
  return {
    orderId: oid,
    passId: pass?.id || passId || '',
    pass,
    orderStatus,
    resultStatus: orderStatus?.resultStatus || '',
    amount: pass?.amount || toNumber(orderStatus?.txnAmount || orderStatus?.amount),
    rawTicket: ticketPass?.raw || null,
  }
}

function extractHistoryList(data) {
  if (Array.isArray(data)) return data
  if (!data || typeof data !== 'object') return []
  const nested = data.data && typeof data.data === 'object' ? data.data : data
  const candidates = [
    nested.passHistoryList,
    nested.passList,
    nested.userPassList,
    nested.historyList,
    nested.passes,
    nested.items,
    nested.result,
    data.passHistoryList,
    data.passList,
  ]
  for (const list of candidates) {
    if (Array.isArray(list)) return list
  }
  return []
}

/**
 * GET /v1/API/GetUserHistoryNewCGG/{userId}
 * Main My Passes / history list.
 */
export async function fetchUserPassHistory({ signal } = {}) {
  if (!urls.busPassUserHistoryNew) {
    throw new Error('Bus Pass API is not configured (VITE_BUS_PASS_BASE_URL)')
  }
  const userId = resolveEntryUserId()
  if (!userId) throw new Error('Missing user_id — open Bus Pass with ?user_id=…&mbt=…')

  const data = await GetRequest(
    `${urls.busPassUserHistoryNew}/${encodeURIComponent(userId)}?`,
    {},
    { signal, headers: busPassAuthHeaders({ 'x-meesewa-version': '5.1' }) },
  )

  const list = extractHistoryList(data)
    .map((item, index) => normalizeOwnedPass(item, index))
    .filter(Boolean)

  return { userId, passes: list, raw: data }
}

/**
 * GET /v1/API/GetUserHistoryCGG/{userId}?passId=
 * Detail for one owned pass (optional).
 */
export async function fetchUserPassHistoryDetail(passId, { signal } = {}) {
  if (!urls.busPassUserHistory) {
    throw new Error('Bus Pass API is not configured (VITE_BUS_PASS_BASE_URL)')
  }
  const userId = resolveEntryUserId()
  if (!userId) throw new Error('Missing user_id')

  const data = await GetRequest(
    `${urls.busPassUserHistory}/${encodeURIComponent(userId)}?`,
    { passId },
    { signal, headers: busPassAuthHeaders({ 'x-meesewa-version': '5.1' }) },
  )
  const list = extractHistoryList(data)
  const first = list[0] || (data?.data && typeof data.data === 'object' ? data.data : data)
  const normalized = normalizeOwnedPass(first, 0)
  return { pass: normalized, raw: data }
}

/**
 * GET /v1/API/GetUserPassSummary/{userId}
 */
export async function fetchUserPassSummary({ signal } = {}) {
  if (!urls.busPassUserSummary) {
    throw new Error('Bus Pass API is not configured (VITE_BUS_PASS_BASE_URL)')
  }
  const userId = resolveEntryUserId()
  if (!userId) throw new Error('Missing user_id')
  return GetRequest(
    `${urls.busPassUserSummary}/${encodeURIComponent(userId)}?`,
    {},
    { signal, headers: busPassAuthHeaders({ 'x-meesewa-version': '5.1' }) },
  )
}

/**
 * GET /v1/API/GetRenewalPassAmount?passType=
 */
export async function fetchRenewalPassAmount(passType, { signal } = {}) {
  if (!urls.busPassRenewalAmount) {
    throw new Error('Bus Pass API is not configured (VITE_BUS_PASS_BASE_URL)')
  }
  const data = await GetRequest(
    urls.busPassRenewalAmount,
    { passType },
    { signal, headers: busPassAuthHeaders({ 'x-meesewa-version': '5.1' }) },
  )
  const payload = data?.data && typeof data.data === 'object' ? data.data : data
  const totalAmount = toNumber(
    payload?.total_amount ?? payload?.totalAmount ?? payload?.pass_amount ?? payload?.passAmount,
  )
  return {
    totalAmount,
    totalAmountLabel: formatInr(totalAmount),
    raw: data,
  }
}

/**
 * Start renewal checkout:
 * GetRenewalPassAmount → IntiateTransactionforCardCGGWeb(RenewalRequestjson)
 * Caller stores pending session + navigates to /bus-pass/payment.
 */
export async function startBusPassRenewal(ownedPass, { signal } = {}) {
  if (!ownedPass?.passTypeId) throw new Error('Pass type is missing for renewal')
  const user = getUserContext() || {}
  const userId = resolveEntryUserId(user.userId)
  if (!userId) throw new Error('Missing user_id — open with ?user_id=…&mbt=…')

  const amountInfo = await fetchRenewalPassAmount(ownedPass.passTypeId, { signal })
  const amount = amountInfo.totalAmount || ownedPass.amount
  if (!(amount > 0)) throw new Error('Renewal amount is not available')

  const renewal = {
    IdNo: String(ownedPass.idNo || '').trim(),
    TicketNo: String(ownedPass.ticketNo || '').trim(),
    OldApplicationNo: String(ownedPass.applicationNo || ownedPass.id || '').trim(),
    UserId: userId,
    PassTypeId: String(ownedPass.passTypeId),
  }

  const result = await initiatePassPayment(
    {
      passTypeId: ownedPass.passTypeId,
      passTypeName: ownedPass.name || '',
      amount,
      form: {
        mobile: ownedPass.mobile || user.mobile || '',
        fullName: ownedPass.holderName || user.name || '',
      },
      renewal,
    },
    { signal },
  )

  rememberPendingBusPassPayment({
    passTypeId: ownedPass.passTypeId,
    passTypeName: ownedPass.name || '',
    amount: result.amount || String(amount),
    txnAmount: result.txnAmount || String(amount),
    orderId: result.orderId,
    mid: result.mid,
    txnToken: result.txnToken,
    tokenType: result.tokenType,
    checkoutJsUrl: result.checkoutJsUrl,
    callbackUrl: result.callbackUrl,
    form: {
      mobile: ownedPass.mobile || user.mobile || '',
      fullName: ownedPass.holderName || user.name || '',
    },
    profileImgUrl: '',
    userId,
    isRenewal: true,
    renewal,
  })

  return result
}
