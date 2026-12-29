const BOOKING_KEY = 'nc:park-booking:v1'
const SELECTED_PARK_KEY = 'nc:selected-park:v1'
const PAYMENT_KEY = 'nc:park-payment:v1'
const CONFIRMED_KEY = 'nc:park-confirmed:v1'

function readJson(key, fallback) {
  if (typeof sessionStorage === 'undefined') return fallback
  try {
    const raw = sessionStorage.getItem(key)
    if (!raw) return fallback
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : fallback
  } catch {
    return fallback
  }
}

function writeJson(key, value) {
  if (typeof sessionStorage === 'undefined') return value
  try {
    sessionStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* ignore */
  }
  return value
}

export function saveSelectedPark(park) {
  return writeJson(SELECTED_PARK_KEY, park || {})
}

export function loadSelectedPark() {
  return readJson(SELECTED_PARK_KEY, {})
}

export function emptyParkBooking() {
  return {
    parkId: '',
    parkName: '',
    image: '',
    city: '',
    departmentId: null,
    latitude: null,
    longitude: null,
    bookingDate: '',
    selection: {},
    totalAmount: 0,
    locked: false,
  }
}

export function loadParkBooking() {
  return { ...emptyParkBooking(), ...readJson(BOOKING_KEY, {}) }
}

export function saveParkBooking(patch) {
  const next = { ...loadParkBooking(), ...patch, savedAt: Date.now() }
  return writeJson(BOOKING_KEY, next)
}

export function clearParkBooking() {
  if (typeof sessionStorage === 'undefined') return
  sessionStorage.removeItem(BOOKING_KEY)
}

export function loadParkPayment() {
  return readJson(PAYMENT_KEY, null)
}

export function saveParkPayment(session) {
  return writeJson(PAYMENT_KEY, session || {})
}

export function loadConfirmedParkBooking(bookingId) {
  const confirmed = readJson(CONFIRMED_KEY, null)
  if (!confirmed) return null
  if (bookingId && confirmed.bookingId !== bookingId) return null
  return confirmed
}

export function saveConfirmedParkBooking(snapshot) {
  return writeJson(CONFIRMED_KEY, snapshot || {})
}

export function clearParkPayment() {
  if (typeof sessionStorage === 'undefined') return
  sessionStorage.removeItem(PAYMENT_KEY)
}
