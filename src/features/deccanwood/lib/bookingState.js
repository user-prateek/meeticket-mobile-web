import {
  clearAdventureSelection,
  loadAdventureSelection,
  saveAdventureSelection,
} from './adventureSelection'

const BOOKING_KEY = 'mt_forest_booking_state'
const GUEST_DEFAULT_KEY = 'mt_forest_guest_default_v1'

const DEFAULT_CONTACT = {
  firstName: '',
  lastName: '',
  mobile: '',
  email: '',
  country: 'India',
  state: '',
  town: '',
  address: '',
  pincode: '',
  aadhaar: '',
  message: '',
}

export function emptyBookingState() {
  return {
    parkId: null,
    destinationId: null,
    destinationName: null,
    description: null,
    location: null,
    image: null,
    rating: 4.6,
    reviewCount: 320,
    checkIn: null,
    checkOut: null,
    nights: 1,
    guests: 1,
    cottages: 1,
    cottageId: null,
    cottageName: null,
    cottagePrice: null,
    guestFee: 0,
    taxes: 0,
    priceBreakdown: null,
    totalAmount: null,
    contact: { ...DEFAULT_CONTACT, countryId: '', stateId: '' },
    paymentMethod: 'upi',
    bookingId: null,
    roomId: null,
    roomName: null,
    checkInTime: null,
    checkOutTime: null,
    noOfPersons: 1,
    roomCount: 1,
    discountAmount: 0,
    amount: null,
    cart: null,
    orderId: null,
    txnToken: null,
    mid: null,
    guidelines: null,
    termsConditions: null,
    packageId: null,
    packageName: null,
    dateId: null,
    date: null,
    price: null,
    savedAt: null,
  }
}

function nightsBetween(checkIn, checkOut) {
  if (!checkIn || !checkOut) return 1
  const start = new Date(`${checkIn}T12:00:00`)
  const end = new Date(`${checkOut}T12:00:00`)
  const diff = Math.round((end - start) / 86400000)
  return Math.max(1, diff)
}

export function computePriceBreakdown(state) {
  const nights = state.nights || nightsBetween(state.checkIn, state.checkOut) || 1
  const cottages = Number(state.roomCount || state.cottages) || 1
  const guests = Number(state.noOfPersons || state.guests) || 1
  const explicit = Number(state.amount)
  const cartTotal = Number(state.cart?.grandTotal)
  const hasExplicit = state.amount != null && Number.isFinite(explicit)
  const hasCart = Boolean(state.cart) && Number.isFinite(cartTotal)
  const cottageUnit = Number(state.cottagePrice ?? state.price ?? 0) || 0
  const cottageLine = hasExplicit
    ? explicit
    : hasCart
      ? cartTotal
      : cottageUnit * nights * cottages
  const guestLine = 0
  const taxes = 0
  const totalAmount = cottageLine
  const nightLabel = `${nights} Night${nights === 1 ? '' : 's'}`
  return {
    nights,
    cottageLine,
    guestLine,
    taxes,
    totalAmount,
    summaryLabel: `${guests} Adult${guests === 1 ? '' : 's'} · ${cottages} Cottage${cottages === 1 ? '' : 's'} · ${nightLabel} · ₹${Math.round(totalAmount)}`,
  }
}

function migrateGuestDefault(state) {
  if (typeof sessionStorage === 'undefined') return state
  try {
    if (sessionStorage.getItem(GUEST_DEFAULT_KEY)) return state
    sessionStorage.setItem(GUEST_DEFAULT_KEY, '1')
    if (Number(state.guests) === 2 && Number(state.noOfPersons) === 2) {
      const next = { ...state, guests: 1, noOfPersons: 1 }
      sessionStorage.setItem(BOOKING_KEY, JSON.stringify(next))
      return next
    }
  } catch {
    /* ignore */
  }
  return state
}

export function loadBookingState() {
  if (typeof sessionStorage === 'undefined') return emptyBookingState()
  try {
    const raw = sessionStorage.getItem(BOOKING_KEY)
    if (raw) {
      return migrateGuestDefault({ ...emptyBookingState(), ...JSON.parse(raw) })
    }
  } catch {
    /* ignore */
  }
  const legacy = loadAdventureSelection()
  if (!legacy) return emptyBookingState()
  return {
    ...emptyBookingState(),
    ...legacy,
    checkIn: legacy.date || null,
    checkOut: legacy.date || null,
    price: legacy.price ?? null,
    cottagePrice: legacy.price ?? null,
  }
}

export function saveBookingState(patch) {
  const current = loadBookingState()
  const next = { ...current, ...patch, savedAt: Date.now() }
  if (patch?.contact) {
    next.contact = { ...current.contact, ...patch.contact }
  }
  if (patch?.roomId != null) next.cottageId = String(patch.roomId)
  if (patch?.cottageId != null && patch?.roomId == null) next.roomId = patch.cottageId
  if (patch?.roomName != null) next.cottageName = patch.roomName
  if (patch?.noOfPersons != null) next.guests = patch.noOfPersons
  if (patch?.guests != null && patch?.noOfPersons == null) next.noOfPersons = patch.guests
  if (patch?.roomCount != null) next.cottages = patch.roomCount
  if (patch?.cottages != null && patch?.roomCount == null) next.roomCount = patch.cottages
  if (next.checkIn && next.checkOut) {
    next.nights = nightsBetween(next.checkIn, next.checkOut)
  }
  const breakdown = computePriceBreakdown(next)
  next.priceBreakdown = breakdown
  next.totalAmount = breakdown.totalAmount
  next.nights = breakdown.nights

  if (typeof sessionStorage !== 'undefined') {
    try {
      sessionStorage.setItem(BOOKING_KEY, JSON.stringify(next))
    } catch {
      /* ignore */
    }
  }

  saveAdventureSelection({
    parkId: next.parkId,
    destinationId: next.destinationId,
    destinationName: next.destinationName,
    location: next.location,
    dateId: next.dateId,
    date: next.checkIn || next.date,
    price: next.price ?? next.cottagePrice,
    packageId: next.packageId,
    packageName: next.packageName,
    savedAt: next.savedAt,
  })

  return next
}

export function clearBookingState() {
  if (typeof sessionStorage !== 'undefined') {
    sessionStorage.removeItem(BOOKING_KEY)
  }
  clearAdventureSelection()
}

export function formatForestDate(iso) {
  if (!iso) return '—'
  const date = new Date(`${iso}T12:00:00`)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: '2-digit',
  })
}

export function formatForestMoney(amount) {
  const value = Number(amount)
  if (!Number.isFinite(value)) return '₹0'
  return `₹${Math.round(value)}`
}

export function createMockBookingId() {
  const stamp = Date.now().toString().slice(-10)
  return `KT${stamp}`
}
