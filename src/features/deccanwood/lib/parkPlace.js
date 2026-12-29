import { fetchPackageDetails } from '../api/forestSafari'
import { loadBookingState, saveBookingState } from './bookingState'

function readCoord(value) {
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

function placeFromBooking(booking) {
  const lat = readCoord(booking?.location?.lat)
  const lon = readCoord(booking?.location?.lng ?? booking?.location?.lon)
  const name = String(
    booking?.location?.label || booking?.destinationName || booking?.packageName || '',
  ).trim()
  if (lat == null || lon == null) return null
  return {
    name: name || 'Deccanwood',
    address: name || 'Deccanwood',
    lat,
    lon,
    placeId: '',
  }
}

/** Park / package coordinates from booking state, then package details if needed. */
export async function resolveDeccanwoodParkPlace({ signal } = {}) {
  const booking = loadBookingState()
  const cached = placeFromBooking(booking)
  if (cached) return cached

  const packageId = String(booking.packageId || booking.destinationId || '').trim()
  if (!packageId) return null

  const detail = await fetchPackageDetails(packageId, { signal })
  const lat = readCoord(detail?.location?.lat)
  const lon = readCoord(detail?.location?.lng)
  if (lat == null || lon == null) return null

  const name = String(detail?.name || booking.destinationName || booking.packageName || '').trim()
  const location = {
    lat,
    lng: lon,
    label: name,
    area: '',
    district: '',
  }
  saveBookingState({
    location,
    destinationName: name || booking.destinationName,
    packageName: name || booking.packageName,
  })
  return {
    name: name || 'Deccanwood',
    address: name || 'Deccanwood',
    lat,
    lon,
    placeId: '',
  }
}
