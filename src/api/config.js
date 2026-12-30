function envUrl(value) {
  return String(value || '').trim().replace(/\/$/, '')
}

export const baseUrl = envUrl(import.meta.env.VITE_METRO_BASE_URL)
export const tgsrtcBaseUrl = envUrl(import.meta.env.VITE_TGSRTC_BASE_URL)
/** Multimodal mix engine (metro + bus in one itinerary). */
export const mixBaseUrl = envUrl(import.meta.env.VITE_MIX_BASE_URL)

const ordersDirectBaseUrl = envUrl(import.meta.env.VITE_ORDERS_BASE_URL)
/** Dev: `/orders-api` is proxied to VITE_ORDERS_BASE_URL (vite.config.js) — required for CORS. */
export const ordersBaseUrl = ordersDirectBaseUrl
export const ordersApiKey = import.meta.env.VITE_ORDERS_API_KEY || ''

/** When `false` / `0`, guest exhibition booking accepts any valid Indian mobile without OTP. */
export const exhibitionRequireOtp = !/^(false|0|no|off)$/i.test(
  String(import.meta.env.VITE_EXHIBITION_REQUIRE_OTP ?? 'true').trim(),
)

/**
 * Ola Ride Availability / Estimate API.
 * Auth: Authorization Bearer = journey query token in jotai.
 * x-app-token = VITE_OLA_CLIENT_ID.
 * Direct browser calls (CORS on server). Restart `npm run dev` after env changes.
 */
export const olaBaseUrl = envUrl(import.meta.env.VITE_OLA_BASE_URL)
/** Bearer token — env fallback when the user has not completed Ola OAuth. */
export const olaAccessToken = import.meta.env.VITE_OLA_ACCESS_TOKEN || ''
/** Optional Ola partner affiliate uid for bookings/create. Backend may also fill this. */
export const olaAffiliateUid = String(import.meta.env.VITE_OLA_AFFILIATE_UID || '').trim()
/**
 * Ola user OAuth (implicit): open authorize URL, callback returns #access_token=.
 * Redirect URI is the registered journey path.
 */
export const olaOauthAuthorizeUrl = envUrl(import.meta.env.VITE_OLA_OAUTH_AUTHORIZE_URL)
export const olaOauthClientId = String(
  import.meta.env.VITE_OLA_CLIENT_ID || 'MjY4YWEwNDUtNWY3Ni00NmI2LTk4OWYtZDRmOGNhOWYyN2Zi',
).trim()
export const olaOauthScope = String(import.meta.env.VITE_OLA_OAUTH_SCOPE || 'profile booking').trim()
/** Registered callback. Must match Ola whitelist exactly. `state` is generated per attempt. */
export const olaOauthRedirectUri = String(import.meta.env.VITE_OLA_OAUTH_REDIRECT_URI || '').trim()

/**
 * Refex MeeTicket API host (staging/production).
 * Set VITE_REFEX_BASE_URL — no trailing slash.
 * Paths: {host}/thirdparty/v1/api/meeticket/{search|payment}
 *
 * Dev: browser calls `/refex-api` → Vite proxy → VITE_REFEX_BASE_URL (CORS).
 * Restart `npm run dev` after changing VITE_REFEX_BASE_URL.
 */
const refexDirectBaseUrl = envUrl(import.meta.env.VITE_REFEX_BASE_URL)
export const refexBaseUrl =
  import.meta.env.DEV && refexDirectBaseUrl ? '/refex-api' : refexDirectBaseUrl

/** Issued by Refex per environment. Prefer a backend proxy in production. */
export const refexClientId = import.meta.env.VITE_REFEX_CLIENT_ID || ''
export const refexClientSecret = import.meta.env.VITE_REFEX_CLIENT_SECRET || ''
export const refexVendorId = import.meta.env.VITE_REFEX_VENDOR_ID || ''
export const refexCorporateName = import.meta.env.VITE_REFEX_CORPORATE_NAME || 'Mee Ticket'
export const refexPartnerName =
  import.meta.env.VITE_REFEX_PARTNER_NAME || refexCorporateName || 'Mee Ticket'
/** Temporary Refex StartTime offset (minutes). From `VITE_REFEX_START_OFFSET_MINUTES`; default 0. */
export const refexStartOffsetMinutes = (() => {
  const raw = Number(import.meta.env.VITE_REFEX_START_OFFSET_MINUTES)
  return Number.isFinite(raw) && raw >= 0 ? raw : 0
})()

const refexApiRoot = refexBaseUrl ? `${refexBaseUrl}/thirdparty/v1/api/meeticket` : ''

const qrDirectBaseUrl = envUrl(import.meta.env.VITE_QR_BASE_URL)
/** Dev: `/qr-api` → VITE_QR_BASE_URL (vite.config.js). */
export const qrBaseUrl = import.meta.env.DEV && qrDirectBaseUrl ? '/qr-api' : qrDirectBaseUrl
export const qrApiKey = import.meta.env.VITE_QR_API_KEY || ''
export const helplineNumber = String(import.meta.env.VITE_HELPLINE_NUMBER || '').trim()

/** Livebus nearby (`/livebus`) + route detail (`/livebus/route`) poll interval. Default 10s. */
export const livebusPollMs = (() => {
  const raw = Number(import.meta.env.VITE_LIVEBUS_POLL_MS)
  return Number.isFinite(raw) && raw >= 1000 ? Math.floor(raw) : 10_000
})()

/**
 * TGSRTC Bus Pass API host.
 * Set VITE_BUS_PASS_BASE_URL — no trailing slash.
 * Dev: `/bus-pass-api` → Vite proxy → VITE_BUS_PASS_BASE_URL (CORS).
 */
const busPassDirectBaseUrl = envUrl(import.meta.env.VITE_BUS_PASS_BASE_URL)
export const busPassBaseUrl =
  import.meta.env.DEV && busPassDirectBaseUrl ? '/bus-pass-api' : busPassDirectBaseUrl
/** Hyderabad district — hardcoded for city Bus Pass list. */
export const busPassDistrictId = Number(import.meta.env.VITE_BUS_PASS_DIST_ID || 16) || 16

/**
 * Park booking / Walker’s Pass API host (`…/parkapiv2/api`).
 */
export const parkApiBaseUrl = envUrl(import.meta.env.VITE_PARK_API_BASE_URL)
/** Default park for `/walker-pass` when `?parkId=` is omitted (Botanical Garden). */
export const walkerPassDefaultParkId = String(
  import.meta.env.VITE_WALKER_PASS_PARK_ID || 'a8f9123b-0e6f-41e3-9328-6e72eca950e0',
).trim()

/**
 * Exhibition entry tickets (e.g. 86th All India Industrial Exhibition, Nampally).
 * Orders live on the same host as journey orders (`VITE_ORDERS_BASE_URL`):
 * POST /api/exhibition/orders — mock fallback when orders URL is unset.
 */
const priceFromEnv = (value, fallback) => {
  const n = Number(value)
  return Number.isFinite(n) && n >= 0 ? n : fallback
}
export const exhibitionTicketPrice = priceFromEnv(import.meta.env.VITE_EXHIBITION_TICKET_PRICE, 50)

/** GET endpoints end with `?`. POST endpoints do not.
 * Metro + TGSRTC journey also send `use_live_distance=true` and
 * `live_distance_provider=google|osrm` from `VITE_MAP_PROVIDER` (see journey.js).
 */
export const urls = {
  journey: `${baseUrl}/journey?`,
  tgsrtcJourney: `${tgsrtcBaseUrl}/journey?`,
  /** Live bus SRP — GET nearby vehicles between rider and destination. */
  nearbyBuses: tgsrtcBaseUrl ? `${tgsrtcBaseUrl}/nearby-buses?` : '',
  /** Live bus detail — GET /vehicles/{id}/eta? (id is path; query built at call site). */
  vehicleEta: tgsrtcBaseUrl ? `${tgsrtcBaseUrl}/vehicles` : '',
  mixJourney: `${mixBaseUrl}/journey?`,
  orders: ordersBaseUrl ? `${ordersBaseUrl}/api/orders` : '',
  olaProducts: olaBaseUrl ? `${olaBaseUrl}/v1/products?` : '',
  refexSearch: refexApiRoot ? `${refexApiRoot}/search` : '',
  refexPayment: refexApiRoot ? `${refexApiRoot}/payment` : '',
  qrGenerate: qrBaseUrl ? `${qrBaseUrl}/qr/generate/v2` : '',
  busPassTypesByDistrict: busPassBaseUrl
    ? `${busPassBaseUrl}/v1/API/GetPassTypesByDistrict?`
    : '',
  busPassDescriptions: busPassBaseUrl
    ? `${busPassBaseUrl}/v1/BusPassType/GetAllPassDescriptions?`
    : '',
  busPassAmount: busPassBaseUrl ? `${busPassBaseUrl}/v1/API/GetPassAmount?` : '',
  busPassEligibility: busPassBaseUrl
    ? `${busPassBaseUrl}/v1/API/CheckPassTypeEligibility`
    : '',
  busPassAesKey: busPassBaseUrl ? `${busPassBaseUrl}/v1/API/GetAesKey` : '',
  // Direct host (no /bus-pass-api proxy) — CGGWeb initiate needs absolute URL in browser.
  busPassInitiatePayment: busPassDirectBaseUrl
    ? `${busPassDirectBaseUrl}/v1/RTCDashboard/IntiateTransactionforCardCGGWeb`
    : '',
  busPassOrderStatusWeb: busPassBaseUrl
    ? `${busPassBaseUrl}/v1/RTCDashboard/OrderStatusCallWeb`
    : '',
  busPassSaveCardPaymentWeb: busPassBaseUrl
    ? `${busPassBaseUrl}/v1/RTCDashboard/SaveCardPaymentTransactionsWeb`
    : '',
  busPassInsertGeneral: busPassBaseUrl
    ? `${busPassBaseUrl}/v1/API/InsertGeneralPassData`
    : '',
  busPassRenewalInitiate: busPassBaseUrl
    ? `${busPassBaseUrl}/v1/API/RenewalInitiate`
    : '',
  busPassRenewalAmount: busPassBaseUrl
    ? `${busPassBaseUrl}/v1/API/GetRenewalPassAmount?`
    : '',
  busPassUserHistoryNew: busPassBaseUrl
    ? `${busPassBaseUrl}/v1/API/GetUserHistoryNewCGG`
    : '',
  busPassUserHistory: busPassBaseUrl
    ? `${busPassBaseUrl}/v1/API/GetUserHistoryCGG`
    : '',
  busPassUserSummary: busPassBaseUrl
    ? `${busPassBaseUrl}/v1/API/GetUserPassSummary`
    : '',
  busPassTicketDetailsForWeb: busPassBaseUrl
    ? `${busPassBaseUrl}/v1/API/GetTicketDetailsForWeb?`
    : '',
  busPassTicketAndPassById: busPassBaseUrl
    ? `${busPassBaseUrl}/v1/API/GetTicketAndPassDetailsById?`
    : '',
  busPassViewTicket: busPassBaseUrl ? `${busPassBaseUrl}/v1/API/ViewTicket?` : '',
  busPassDetailsByPassId: busPassBaseUrl
    ? `${busPassBaseUrl}/v1/API/GetPassDetailsByPassId?`
    : '',
  walkerPassLocations: parkApiBaseUrl
    ? `${parkApiBaseUrl}/Master/GetPassLocationMasters?`
    : '',
  walkerPassAddUser: parkApiBaseUrl
    ? `${parkApiBaseUrl}/Transaction/AddPassUserDetails`
    : '',
  walkerPassInitiatePayment: parkApiBaseUrl
    ? `${parkApiBaseUrl}/v2/PaymentTransaction/IntiateTransactionforCard`
    : '',
  walkerPassOrderStatus: parkApiBaseUrl
    ? `${parkApiBaseUrl}/v3/PaymentTransaction/OrderStatusCall`
    : '',
  /** Web checkout: initiate Paytm order for a walker pass. */
  walkerPassWebTransaction: parkApiBaseUrl
    ? `${parkApiBaseUrl}/BotanicalWalkersPassWeb/Transaction`
    : '',
  /** POST …/OrderStatusCall/{orderId} — verify payment + pass details. */
  walkerPassWebOrderStatus: parkApiBaseUrl
    ? `${parkApiBaseUrl}/BotanicalWalkersPassWeb/OrderStatusCall`
    : '',
  walkerPassView: parkApiBaseUrl ? `${parkApiBaseUrl}/WalkersPass/ViewPass` : '',
  walkerPassHistory: parkApiBaseUrl
    ? `${parkApiBaseUrl}/WalkersPass/GetParkPassesHistory`
    : '',
  /** Exhibition entry tickets — same host as journey orders (`VITE_ORDERS_BASE_URL`). */
  exhibitionConfig: ordersBaseUrl ? `${ordersBaseUrl}/api/config` : '',
  exhibitionOrders: ordersBaseUrl ? `${ordersBaseUrl}/api/exhibition/orders` : '',
  /** Guest OTP: POST /otp/send, POST /otp/verify; GET /guest/bookings with guest token. */
  exhibitionOtpSend: ordersBaseUrl ? `${ordersBaseUrl}/api/exhibition/otp/send` : '',
  exhibitionOtpVerify: ordersBaseUrl ? `${ordersBaseUrl}/api/exhibition/otp/verify` : '',
  exhibitionGuestBookings: ordersBaseUrl ? `${ordersBaseUrl}/api/exhibition/guest/bookings` : '',
  /** GET /api/exhibition/users/{identifier}/bookings — identifier is mobile or user id. */
  exhibitionUserBookings: ordersBaseUrl ? `${ordersBaseUrl}/api/exhibition/users` : '',
}
