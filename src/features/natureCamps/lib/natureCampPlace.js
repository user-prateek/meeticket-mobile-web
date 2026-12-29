import { fetchNatureCamps, fetchParkBookingDetails, resolveParkMobile } from '../api/parkApi'
import {
  loadConfirmedParkBooking,
  loadParkBooking,
  loadSelectedPark,
  saveSelectedPark,
} from './parkBookingState'
import { mapNatureCamp, mapTicketDetails } from './parkMap'

const TRIP_KEY = 'nc:trip:v1'

function parkBase(parkId) {
  return `/nature-camps/${encodeURIComponent(parkId)}`
}

export function natureCampCalendarPath(parkId) {
  return parkBase(parkId)
}

export function natureCampBookPath(parkId) {
  return `${parkBase(parkId)}/book`
}

export function natureCampPaymentPath(parkId) {
  return `${parkBase(parkId)}/payment`
}

export function natureCampSuccessPath(parkId, bookingId) {
  const id = String(bookingId || '').trim()
  return `${parkBase(parkId)}/success${id ? `?bookingId=${encodeURIComponent(id)}` : ''}`
}

export function natureCampRidePath(parkId, service, bookingId) {
  const id = String(bookingId || '').trim()
  return `${parkBase(parkId)}/${service}${id ? `?bookingId=${encodeURIComponent(id)}` : ''}`
}

function coord(value) {
  if (value == null || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

export function hasParkCoords(park) {
  const lat = coord(park?.latitude)
  const lon = coord(park?.longitude)
  return lat != null && lon != null && !(lat === 0 && lon === 0)
}

export function openParkMap(park) {
  if (!hasParkCoords(park)) return
  window.open(
    `https://www.google.com/maps/search/?api=1&query=${park.latitude},${park.longitude}`,
    '_blank',
  )
}

function storedPark(parkId, bookingId) {
  const candidates = [loadConfirmedParkBooking(bookingId), loadParkBooking(), loadSelectedPark()]
  return candidates.find((park) => park?.parkId === parkId && hasParkCoords(park)) || null
}

/** Listing details for a park, including coordinates the details API omits. */
export async function resolveNatureCamp(parkId, { bookingId = '', signal } = {}) {
  const cached = storedPark(parkId, bookingId)
  if (cached) return cached
  const rows = await fetchNatureCamps({ signal })
  const match = rows.map(mapNatureCamp).find((park) => park.parkId === parkId)
  if (!match) return null
  const selected = loadSelectedPark()
  if (!selected.parkId || selected.parkId === parkId) saveSelectedPark(match)
  return match
}

/** Pickup & Drop location for the park on a confirmed booking. */
export async function resolveNatureCampPlace(parkId, bookingId, { signal } = {}) {
  let targetParkId = parkId
  let parkName = ''
  const confirmed = bookingId ? loadConfirmedParkBooking(bookingId) : null
  if (confirmed) {
    targetParkId = confirmed.parkId || parkId
    parkName = confirmed.parkName || ''
  } else if (bookingId) {
    const ticket = mapTicketDetails(await fetchParkBookingDetails(bookingId, { signal }), bookingId)
    targetParkId = ticket.parkId || parkId
    parkName = ticket.parkName
  }

  const park = await resolveNatureCamp(targetParkId, { bookingId, signal })
  if (!hasParkCoords(park)) return null
  const name = parkName || park.parkName || 'Park'
  return {
    name,
    address: park.city || name,
    lat: coord(park.latitude),
    lon: coord(park.longitude),
    placeId: '',
  }
}

export function resolveNatureCampMobile(bookingId) {
  const confirmed = bookingId ? loadConfirmedParkBooking(bookingId) : null
  return String(confirmed?.mobile || resolveParkMobile() || '').trim()
}

/** Remember user coordinates when a park route is opened directly. */
export function captureNatureCampTrip(search = '') {
  const params = new URLSearchParams(search)
  const fromLat = coord(params.get('from_lat'))
  const fromLon = coord(params.get('from_lon'))
  const toLat = coord(params.get('to_lat'))
  const toLon = coord(params.get('to_lon'))
  if ((fromLat == null || fromLon == null) && (toLat == null || toLon == null)) return
  try {
    sessionStorage.setItem(
      TRIP_KEY,
      JSON.stringify({
        fromLat,
        fromLon,
        toLat,
        toLon,
        from: params.get('from') || '',
        to: params.get('to') || '',
      }),
    )
  } catch {
    /* ignore */
  }
}

export function loadNatureCampTrip() {
  try {
    const raw = sessionStorage.getItem(TRIP_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}
