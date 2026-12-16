import { parseUserQuery } from '../../lib/userContext'

/**
 * POST /api/orders body for livebus. RTC leg_info still uses fixed dummy stops/ids
 * until list/stops APIs feed real values; amount_paise comes from trip.fareInr.
 */
export const LIVEBUS_DUMMY_ORDER_PAYLOAD = {
  user_id: '3ef80b62-90fc-47f0-bb9e-b2d6df7161fe',
  name: 'Test User',
  email: 'test@example.com',
  pickup_lat: 17.3924223,
  pickup_lng: 78.4675956,
  pickup_place_name: 'Hyderabad Deccan Nampally',
  drop_lat: 17.4036398,
  drop_lng: 78.4653197,
  drop_place_name: 'Lakdi-ka-pul',
  legs: [
    {
      leg_type: 'RTC',
      leg_info: {
        source_stop_id: '0Yr3hLAU',
        destination_stop_id: 'USn7tbeB',
        route_id: '9Q0BPQFs',
        travel_date: '2026-11-20',
        FromLocName: 'NAMPALLY RAILWAY STATION',
        ToLocName: 'LAKDIKAPOOL',
        service_category: 'CITY ORDINARY',
        trip_id: '41986458',
        trip_instance_id: '41986458@20261120',
        source_stop_lat: 17.39215949442458,
        source_stop_lng: 78.47004978666432,
        destination_stop_lat: 17.403609,
        destination_stop_lng: 78.464974,
        ExpectedStartTime: '2026-11-20 12:15:06',
        ExpectedEndTime: '2026-11-20 12:20:15',
      },
      fare_id: '9Q0BPQFs',
      payment_mode: 'ONLINE',
    },
  ],
}

function resolveUserId(fromUrl) {
  const raw = fromUrl?.userId ?? import.meta.env.VITE_ORDER_USER_ID ?? LIVEBUS_DUMMY_ORDER_PAYLOAD.user_id
  const str = String(raw ?? '').trim()
  if (!str) return LIVEBUS_DUMMY_ORDER_PAYLOAD.user_id
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(str)) return str
  return /^\d+$/.test(str) ? Number(str) : str
}

function livebusSearch(search) {
  if (search != null && String(search).trim() !== '') return search
  if (typeof window !== 'undefined') return window.location.search
  return ''
}

/**
 * Clone dummy payload; amount from trip.fareInr × seats (INR → paise).
 * Mobile is taken only from the livebus URL (`mobile` / `phone` / `phone_number`).
 */
export function buildLiveBusOrderPayload({ seats = 1, trip, search } = {}) {
  const count = Math.max(1, Number(seats) || 1)
  const unitInr = Number(trip?.fareInr)
  if (!Number.isFinite(unitInr) || unitInr <= 0) {
    throw new Error('Fare is unavailable')
  }
  const fromUrl = parseUserQuery(livebusSearch(search)) || {}
  const mobile = String(fromUrl.mobile || '').trim()
  if (!mobile) {
    throw new Error('Mobile number is required in the URL')
  }
  const amountPaise = Math.round(unitInr * 100) * count
  const base = LIVEBUS_DUMMY_ORDER_PAYLOAD
  const leg = base.legs[0]
  const routeCode = String(trip?.code || '').trim()
  const routeName = String(trip?.routeName || routeCode || '').trim()
  const category = String(trip?.category || '').trim()
  const board = String(trip?.boardingStop || '').trim()
  const alight = String(trip?.alightingStop || '').trim()

  return {
    ...base,
    user_id: resolveUserId(fromUrl),
    name: fromUrl.name || import.meta.env.VITE_ORDER_USER_NAME || base.name,
    mobile,
    email: fromUrl.email || import.meta.env.VITE_ORDER_USER_EMAIL || base.email,
    pickup_place_name: board || base.pickup_place_name,
    drop_place_name: alight || base.drop_place_name,
    legs: [
      {
        ...leg,
        leg_info: {
          ...leg.leg_info,
          adult_count: count,
          ...(routeName ? { route_name: routeName } : {}),
          ...(routeCode ? { bus_number: routeCode } : {}),
          ...(category ? { service_category: category } : {}),
          ...(board ? { FromLocName: board } : {}),
          ...(alight ? { ToLocName: alight } : {}),
        },
        amount_paise: amountPaise,
      },
    ],
  }
}
