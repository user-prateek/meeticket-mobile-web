import {
  getAdventureHeroImage,
  getAvailability,
  getDestinationDetail,
  getDestinationListing,
  getDestinations,
  getPackages,
} from '../../../data/forestSafari'
import {
  getParkDistances,
  getParkListing,
  getParkRatings,
} from '../data/parkDataSource'
import { mergeParkData } from '../utils/mergeParkData'
import { createMockBookingId } from '../lib/bookingState'
import { getDeccanwoodToken, rejectIfUnauthorized } from '../lib/authSession'

/**
 * Thin API adapters. Park hub / detail still mock; packages listing uses GetAllPackages.
 * Booking calls send the bearer captured from the native deccanAuth handoff.
 */

const DECCANWOOD_FALLBACK_BASE = 'https://meeticket.telangana.gov.in/deccanwood/api'
const DECCANWOOD_DIRECT_BASE = String(
  import.meta.env.VITE_DECCANWOOD_BASE_URL || DECCANWOOD_FALLBACK_BASE,
)
  .trim()
  .replace(/\/$/, '')

/** Direct Deccanwood API host. Same origin in dev and production. */
export const deccanwoodBaseUrl = DECCANWOOD_DIRECT_BASE

function toIso(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function startOfDay(date = new Date()) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

/** Mock date strip / calendar slots until a real availability API exists. */
function buildMockAvailability(destinationId, startDate = new Date()) {
  const rows = []
  const start = startOfDay(startDate)
  const end = new Date(start.getFullYear(), start.getMonth() + 6, 0)

  for (let cursor = new Date(start); cursor <= end; cursor.setDate(cursor.getDate() + 1)) {
    const iso = toIso(cursor)
    rows.push({
      id: `av-${destinationId}-${iso}`,
      destinationId,
      date: iso,
      price: null,
      available: true,
      slotsLeft: 10,
    })
  }

  return rows
}

/**
 * Map GetAllPackages row → DestinationCard listing shape.
 */
export function mapApiPackageToDestination(pkg, parkId = '1') {
  const id = String(pkg.packageId)
  const images = (Array.isArray(pkg.packageImages) ? pkg.packageImages : [])
    .map((row) => String(row?.imageUrl || '').trim())
    .filter(Boolean)

  const lat = pkg.latitude != null ? Number(pkg.latitude) : null
  const lng = pkg.longitude != null ? Number(pkg.longitude) : null
  const hasCoords = Number.isFinite(lat) && Number.isFinite(lng)

  return {
    id,
    parkId: String(parkId || '1'),
    packageId: pkg.packageId,
    name: pkg.packageName || 'Package',
    description: pkg.description || '',
    information: pkg.information,
    checkInTime: pkg.checkInTime,
    checkOutTime: pkg.checkOutTime,
    guidelines: pkg.guidelines || '',
    cancellationPolicy: pkg.cancellationPolicy || '',
    termsConditions: pkg.termsConditions || '',
    privacyPolicy: pkg.privacyPolicy || '',
    images,
    image: images[0] || '',
    location: {
      lat: hasCoords ? lat : null,
      lng: hasCoords ? lng : null,
      label: pkg.packageName || '',
      area: '',
      district: '',
    },
    facilities: [],
    packages: [
      {
        id: `pkg-${id}`,
        destinationId: id,
        name: pkg.packageName || 'Package',
        description: pkg.description || '',
        basePrice: null,
        currency: 'INR',
      },
    ],
    availability: buildMockAvailability(id),
    isActive: pkg.isActive === true,
  }
}

function authHeaders() {
  const token = getDeccanwoodToken()
  if (!token) {
    throw new Error('Deccanwood sign-in is required')
  }
  return {
    accept: '*/*',
    Authorization: `Bearer ${token}`,
  }
}

/** Rooms query datetime: YYYY-MM-DDTHH:mm. */
export function toPackageApiDateTime(isoDate, time) {
  const day = String(isoDate || '').slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null
  const match = String(time || '').match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i)
  if (!match) return `${day}T00:00`
  let hours = Number(match[1])
  const meridiem = (match[3] || '').toUpperCase()
  if (meridiem === 'PM' && hours < 12) hours += 12
  if (meridiem === 'AM' && hours === 12) hours = 0
  return `${day}T${String(hours).padStart(2, '0')}:${match[2]}`
}

function fallbackStayDates() {
  const start = new Date()
  const end = new Date()
  end.setDate(end.getDate() + 1)
  return { checkIn: toIso(start), checkOut: toIso(end) }
}

function unwrapPackageDetails(payload) {
  const nested = payload?.data?.data
  if (nested && typeof nested === 'object' && !Array.isArray(nested)) return nested
  const data = payload?.data
  if (data && typeof data === 'object' && !Array.isArray(data)) return data
  return payload && typeof payload === 'object' ? payload : {}
}

export function mapPackageDetailsResponse(payload, packageId) {
  const data = unwrapPackageDetails(payload)
  const images = (Array.isArray(data.packageImages) ? data.packageImages : [])
    .map((row) => String(row?.imageUrl || '').trim())
    .filter(Boolean)
  if (!images.length && data.image) images.push(String(data.image))

  const lat = data.latitude != null ? Number(data.latitude) : null
  const lng = data.longitude != null ? Number(data.longitude) : null
  const hasCoords = Number.isFinite(lat) && Number.isFinite(lng)
  const itinerary = data.twoDayItinerarySchedule || {}

  return {
    id: String(packageId),
    packageId: Number(packageId) || packageId,
    name: data.title || 'Package',
    image: images[0] || data.image || '',
    images,
    highlights: Array.isArray(data.highlights) ? data.highlights : [],
    notes: Array.isArray(data.notes) ? data.notes : [],
    discounts: Array.isArray(data.discounts) ? data.discounts : [],
    cancellationPolicy: data.cancellationPolicy || '',
    termsConditions: data.termsConditions || '',
    privacyPolicy: data.privacyPolicy || '',
    roomsSummary: Array.isArray(data.rooms) ? data.rooms : [],
    itinerary: {
      checkInTime: itinerary.checkInTime || '',
      checkOutTime: itinerary.checkOutTime || '',
    },
    location: {
      lat: hasCoords ? lat : null,
      lng: hasCoords ? lng : null,
      label: data.title || '',
      area: '',
      district: '',
    },
  }
}

export function mapPackageRoomToCottage(room) {
  const images = (Array.isArray(room.images) ? room.images : [])
    .map((url) => String(url || '').trim())
    .filter(Boolean)
  const pricing = Array.isArray(room.pricingDetails) ? room.pricingDetails : []
  const calendar = Array.isArray(room.calendar) ? room.calendar : []
  const maxPersons = pricing.reduce((max, row) => {
    const n = Number(row?.numberOfPersonsAllowed) || 0
    return n > max ? n : max
  }, 0)
  const dayAmounts = pricing
    .map((row) => Number(row?.amountPerDay))
    .filter((amount) => Number.isFinite(amount))

  return {
    id: String(room.roomId),
    roomId: room.roomId,
    packageId: room.packageId,
    name: room.roomName || 'Cottage',
    image: images[0] || '',
    images,
    pricePerNight: Number(room.tariffPerDay) || Number(room.amountAfterDiscount) || 0,
    tariffPerDay: Number(room.tariffPerDay) || 0,
    fromPrice: dayAmounts.length ? Math.min(...dayAmounts) : null,
    overview: room.overview || '',
    specialOffers: room.specialOffers || '',
    remarks: room.remarks || '',
    guestsLabel: maxPersons > 0 ? `Up to ${maxPersons} guests` : 'Flexible occupancy',
    specs: room.noOfHousesAvailable != null ? `${room.noOfHousesAvailable} available` : '',
    available: Number(room.noOfHousesAvailable) || 0,
    noOfHousesAvailable: Number(room.noOfHousesAvailable) || 0,
    roomLimit: Number(room.roomLimit) || 0,
    hasDiscount: room.hasDiscount === true,
    discountType: room.discountType || '',
    discountValue: Number(room.discountValue) || 0,
    pricingDetails: pricing,
    calendar,
    latitude: room.latitude,
    longitude: room.longitude,
    isActive: room.isActive !== false,
  }
}

/**
 * Per-night amount for a guest count.
 * Prefer pricingDetails tier for that adult count; else tariffPerDay × guests
 * (day packages like Nature Trails are priced per person).
 */
export function roomPriceForGuests(cottage, guests = 1) {
  const tariff = Number(cottage?.pricePerNight) || 0
  const count = Math.max(1, Number(guests) || 1)
  const pricing = (Array.isArray(cottage?.pricingDetails) ? cottage.pricingDetails : [])
    .map((row) => ({
      persons: Number(row?.numberOfPersonsAllowed) || 0,
      amount: Number(row?.amountAfterDiscount ?? row?.amountPerDay),
    }))
    .filter((row) => row.persons > 0 && Number.isFinite(row.amount))

  if (!pricing.length) {
    return tariff * count
  }

  const exact = pricing.find((row) => row.persons === count)
  if (exact) return exact.amount

  const covering = pricing
    .filter((row) => row.persons >= count)
    .sort((a, b) => a.persons - b.persons)
  if (covering[0]) return covering[0].amount

  const highest = [...pricing].sort((a, b) => b.persons - a.persons)[0]
  return highest?.amount ?? tariff * count
}

let packagesInflight = null

async function requestGetAllPackages(parkId, signal) {
  const url = `${deccanwoodBaseUrl}/WebBooking/GetAllPackages`
  const response = await fetch(url, {
    method: 'GET',
    headers: authHeaders(),
    signal,
  })

  rejectIfUnauthorized(response)
  if (!response.ok) {
    const error = new Error(`GetAllPackages failed (${response.status})`)
    error.status = response.status
    throw error
  }

  const data = await response.json()
  const rows = Array.isArray(data) ? data : []

  return rows
    .filter((pkg) => pkg && pkg.isActive === true && pkg.isdeleted !== true)
    .map((pkg) => mapApiPackageToDestination(pkg, parkId))
}

/**
 * GET WebBooking/GetAllPackages — returns only active, non-deleted packages
 * mapped for PackagesPage cards.
 * One in-flight call is shared, and a failed first attempt is retried once.
 */
export function fetchGetAllPackages({ parkId = '1', signal } = {}) {
  if (packagesInflight) return packagesInflight

  packagesInflight = (async () => {
    try {
      return await requestGetAllPackages(parkId, signal)
    } catch (err) {
      if (signal?.aborted || err?.name === 'AbortError' || err?.status === 401) throw err
      await new Promise((resolve) => setTimeout(resolve, 400))
      if (signal?.aborted) throw err
      return await requestGetAllPackages(parkId, signal)
    }
  })().finally(() => {
    packagesInflight = null
  })

  return packagesInflight
}

/**
 * GET MobileApplication/GetPackageDetails?packageId=
 */
export async function fetchPackageDetails(packageId, { signal } = {}) {
  const id = String(packageId || '').trim()
  if (!id) throw new Error('packageId is required')

  const url = `${deccanwoodBaseUrl}/MobileApplication/GetPackageDetails?packageId=${encodeURIComponent(id)}`
  const response = await fetch(url, {
    method: 'GET',
    headers: authHeaders(),
    signal,
  })

  rejectIfUnauthorized(response)
  if (!response.ok) {
    throw new Error(`GetPackageDetails failed (${response.status})`)
  }

  const payload = await response.json()
  return mapPackageDetailsResponse(payload, id)
}

/**
 * GET WebBooking/GetAllPackageRoomsByPackageId?packageId=&FromDate=&ToDate=
 */
function roomRows(payload) {
  if (Array.isArray(payload)) return payload
  if (Array.isArray(payload?.data)) return payload.data
  if (Array.isArray(payload?.data?.data)) return payload.data.data
  return []
}

export async function fetchPackageRooms({
  packageId,
  fromDate,
  toDate,
  fromTime,
  toTime,
  withDates = true,
  signal,
} = {}) {
  const id = String(packageId || '').trim()
  if (!id) throw new Error('packageId is required')

  const params = new URLSearchParams({ packageId: id })
  if (withDates) {
    const fallback = fallbackStayDates()
    const from = toPackageApiDateTime(fromDate, fromTime) || toPackageApiDateTime(fallback.checkIn)
    const to = toPackageApiDateTime(toDate, toTime) || toPackageApiDateTime(fallback.checkOut)
    params.set('FromDate', from)
    params.set('ToDate', to)
  }
  const url = `${deccanwoodBaseUrl}/WebBooking/GetAllPackageRoomsByPackageId?${params.toString()}`
  const response = await fetch(url, {
    method: 'GET',
    headers: authHeaders(),
    signal,
  })

  rejectIfUnauthorized(response)
  if (!response.ok) {
    throw new Error(`GetAllPackageRoomsByPackageId failed (${response.status})`)
  }

  const data = await response.json()
  return roomRows(data)
    .filter((room) => room && room.isActive !== false)
    .map(mapPackageRoomToCottage)
}

/**
 * Load detail page payload: package details + rooms in parallel.
 */
let detailInflight = null
let detailKey = ''

export function fetchPackageDetailPage({
  packageId,
  checkIn,
  checkOut,
  fromTime,
  toTime,
  signal,
} = {}) {
  const key = `${packageId}|${checkIn || ''}|${checkOut || ''}|${fromTime || ''}|${toTime || ''}`
  if (detailInflight && detailKey === key) return detailInflight
  detailKey = key
  detailInflight = Promise.all([
    fetchPackageDetails(packageId, { signal }),
    fetchPackageRooms({
      packageId,
      fromDate: checkIn,
      toDate: checkOut,
      fromTime,
      toTime,
      signal,
    }),
  ])
    .then(([details, cottages]) => ({ ...details, cottages }))
    .finally(() => {
      detailInflight = null
    })
  return detailInflight
}

export function fetchParkHub() {
  return mergeParkData(getParkListing(), getParkRatings(), getParkDistances())
}

export function fetchDestinations(parkId) {
  const all = getDestinationListing()
  if (!parkId) return all
  return all.filter((item) => item.parkId === parkId)
}

export function fetchDestinationDetail(destinationId) {
  return getDestinationDetail(destinationId)
}

export function fetchAvailability(destinationId) {
  return getAvailability().filter((row) => !destinationId || row.destinationId === destinationId)
}

export function fetchPackages(destinationId) {
  return getPackages().filter((row) => !destinationId || row.destinationId === destinationId)
}

export function fetchHeroImage() {
  return getAdventureHeroImage()
}

export function fetchRawDestinations() {
  return getDestinations()
}

/** Mock booking create — returns id for success page. */
export function createForestBooking(_payload) {
  return {
    ok: true,
    bookingId: createMockBookingId(),
  }
}
