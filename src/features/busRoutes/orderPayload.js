import { parseUserQuery, resolveEntryUserId } from '../../lib/userContext'
import { todayDateString } from '../busTicket/format'

/** URL / in-memory `user_id` first; VITE_ORDER_USER_ID temporary fallback. */
function resolveUserId(fromUrl) {
  const str = resolveEntryUserId(fromUrl?.userId)
  if (!str) {
    throw new Error('Missing user_id — open with ?user_id=… in the URL')
  }
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(str)) return str
  return /^\d+$/.test(str) ? Number(str) : str
}

function livebusSearch(search) {
  if (search != null && String(search).trim() !== '') return search
  if (typeof window !== 'undefined') return window.location.search
  return ''
}

function pad2(n) {
  return String(n).padStart(2, '0')
}

/** Local wall-clock `YYYY-MM-DD HH:mm:ss` for Expected* fields. */
function orderStamp(date = new Date()) {
  return `${todayDateString(date)} ${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`
}

function readCoord(...values) {
  for (const value of values) {
    const n = Number(value)
    if (Number.isFinite(n)) return n
  }
  return null
}

/**
 * Livebus create-order body from summary trip + URL (`mobile` required).
 * Stop / route ids and names come from ETA + query — no dummy Nampally payload.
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

  const sourceStopId = String(trip?.boardingStopId || '').trim()
  const destinationStopId = String(trip?.alightingStopId || '').trim()
  const routeId = String(trip?.routeId || '').trim()
  if (!sourceStopId || !destinationStopId) {
    throw new Error('Boarding and alighting stops are required')
  }
  if (!routeId) {
    throw new Error('Route id is required')
  }

  const boardLat = readCoord(trip?.boardingLat)
  const boardLng = readCoord(trip?.boardingLng)
  const alightLat = readCoord(trip?.alightingLat)
  const alightLng = readCoord(trip?.alightingLng)
  if (boardLat == null || boardLng == null || alightLat == null || alightLng == null) {
    throw new Error('Stop coordinates are required')
  }

  const boardName = String(trip?.boardingStop || trip?.fromPlace || '').trim()
  const alightName = String(trip?.alightingStop || trip?.toPlace || '').trim()
  if (!boardName || !alightName) {
    throw new Error('Stop names are required')
  }

  const tripId = String(trip?.tripId || '').trim()
  const date = todayDateString()
  const compactDate = date.replace(/-/g, '')
  const start = new Date()
  const end = new Date(start.getTime() + 20 * 60 * 1000)
  const routeCode = String(trip?.code || '').trim()
  const routeName = String(trip?.routeName || routeCode || '').trim()
  const category = String(trip?.category || '').trim()
  const amountPaise = Math.round(unitInr * 100) * count

  return {
    user_id: resolveUserId(fromUrl),
    name: fromUrl.name || import.meta.env.VITE_ORDER_USER_NAME || 'Guest',
    mobile,
    email: fromUrl.email || import.meta.env.VITE_ORDER_USER_EMAIL || '',
    pickup_lat: boardLat,
    pickup_lng: boardLng,
    pickup_place_name: boardName,
    drop_lat: alightLat,
    drop_lng: alightLng,
    drop_place_name: alightName,
    legs: [
      {
        leg_type: 'RTC',
        fare_id: routeId,
        leg_info: {
          source_stop_id: sourceStopId,
          destination_stop_id: destinationStopId,
          route_id: routeId,
          travel_date: date,
          FromLocName: boardName,
          ToLocName: alightName,
          service_category: category || undefined,
          trip_id: tripId || undefined,
          trip_instance_id: tripId ? `${tripId}@${compactDate}` : undefined,
          source_stop_lat: boardLat,
          source_stop_lng: boardLng,
          destination_stop_lat: alightLat,
          destination_stop_lng: alightLng,
          ExpectedStartTime: orderStamp(start),
          ExpectedEndTime: orderStamp(end),
          adult_count: count,
          ...(routeName ? { route_name: routeName } : {}),
          ...(routeCode ? { bus_number: routeCode } : {}),
        },
        amount_paise: amountPaise,
        payment_mode: 'ONLINE',
      },
    ],
  }
}
