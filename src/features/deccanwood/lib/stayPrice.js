export function isoToday(date = new Date()) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function nextDay(iso) {
  const date = new Date(`${String(iso).slice(0, 10)}T12:00:00`)
  date.setDate(date.getDate() + 1)
  return isoToday(date)
}

export function dateOnly(value) {
  return String(value || '').slice(0, 10)
}

/** Keep a future stay; otherwise default to today and tomorrow. */
export function resolveStayDates(checkIn, checkOut, today = isoToday()) {
  const from = dateOnly(checkIn)
  const to = dateOnly(checkOut)
  const start = from && from >= today ? from : today
  const end = to && to > start ? to : nextDay(start)
  return { checkIn: start, checkOut: end }
}

/** Nights from check-in up to, but not including, check-out. */
export function stayNights(checkIn, checkOut) {
  const nights = []
  let cursor = dateOnly(checkIn)
  const end = dateOnly(checkOut)
  if (!cursor || !end || cursor >= end) return nights
  while (cursor < end) {
    nights.push(cursor)
    cursor = nextDay(cursor)
  }
  return nights
}

export function clockFromLabel(time) {
  const match = String(time || '').match(/(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?/i)
  if (!match) return null
  let hours = Number(match[1])
  const minutes = match[2]
  const seconds = match[3] || '00'
  const meridiem = (match[4] || '').toUpperCase()
  if (meridiem === 'PM' && hours < 12) hours += 12
  if (meridiem === 'AM' && hours === 12) hours = 0
  return {
    hm: `${String(hours).padStart(2, '0')}:${minutes}`,
    hms: `${String(hours).padStart(2, '0')}:${minutes}:${seconds}`,
  }
}

export function combineDateTime(isoDate, time) {
  const day = dateOnly(isoDate)
  const clock = clockFromLabel(time)
  return `${day}T${clock?.hms || '00:00:00'}`
}

function numeric(value) {
  if (value == null || value === '') return NaN
  return Number(value)
}

function dayRow(calendar, iso) {
  const key = dateOnly(iso)
  return (calendar || []).find((row) => dateOnly(row?.date) === key) || null
}

/**
 * Existing stay does not overlap when its checkout is on or before the new
 * check-in, or its check-in is on or after the new checkout.
 */
export function staysOverlap(existingFrom, existingTo, nextFrom, nextTo) {
  const aIn = dateOnly(existingFrom)
  const aOut = dateOnly(existingTo)
  const bIn = dateOnly(nextFrom)
  const bOut = dateOnly(nextTo)
  if (!aIn || !aOut || !bIn || !bOut) return false
  if (aOut <= bIn) return false
  if (aIn >= bOut) return false
  return true
}

/** Guest tier for a headcount: exact match, else the next tier up, else the highest. */
export function tierForGuests(pricingDetails, guests) {
  const rows = (pricingDetails || []).filter(
    (row) => Number(row?.numberOfPersonsAllowed) > 0,
  )
  if (!rows.length) return null
  const count = Math.max(1, Number(guests) || 1)
  const exact = rows.find((row) => Number(row.numberOfPersonsAllowed) === count)
  if (exact) return exact
  const covering = rows
    .filter((row) => Number(row.numberOfPersonsAllowed) >= count)
    .sort((a, b) => Number(a.numberOfPersonsAllowed) - Number(b.numberOfPersonsAllowed))
  if (covering[0]) return covering[0]
  return [...rows].sort(
    (a, b) => Number(b.numberOfPersonsAllowed) - Number(a.numberOfPersonsAllowed),
  )[0]
}

export function minimumAmountPerDay(rooms = []) {
  let min = null
  for (const room of rooms) {
    const rows = room?.pricingDetails || []
    for (const row of rows) {
      const amount = Number(row?.amountPerDay)
      if (!Number.isFinite(amount)) continue
      if (min == null || amount < min) min = amount
    }
  }
  return min
}

export function bookableCalendarDates(calendar = [], today = isoToday()) {
  return calendar.filter((row) => {
    const day = dateOnly(row?.date)
    return day >= today && Number(row?.housesLeft) > 0 && row?.isBlockedOut !== true
  })
}

/**
 * Local fare. Guest fee and tax are not part of this total.
 */
export function calculateStayPrice({
  checkIn,
  checkOut,
  roomCount = 1,
  pricingTier = null,
  calendar = [],
  tariffPerDay = 0,
  roomLimit = 0,
  hasDiscount = false,
  discountType = '',
  discountValue = 0,
  cartLines = [],
  packageId,
  roomId,
} = {}) {
  const nights = stayNights(checkIn, checkOut)
  const count = Math.max(1, Number(roomCount) || 1)
  const guestCount = Number(pricingTier?.numberOfPersonsAllowed) || 0
  let subtotal = 0
  let discount = 0
  let cap = Infinity

  for (const night of nights) {
    const day = dayRow(calendar, night)
    const nightTier =
      (guestCount && tierForGuests(day?.pricingDetails, guestCount)) || pricingTier
    const tierRate = numeric(nightTier?.amountPerDay)
    const tierDiscounted = numeric(nightTier?.amountAfterDiscount)
    const dayPrice = numeric(day?.price)
    const rate = Number.isFinite(tierRate)
      ? tierRate
      : Number.isFinite(dayPrice)
        ? dayPrice
        : Number(tariffPerDay) || 0
    const dayAfter = numeric(day?.amountAfterDiscount)
    const discounted =
      Number.isFinite(tierRate) && Number.isFinite(tierDiscounted)
        ? tierDiscounted
        : !Number.isFinite(tierRate) && Number.isFinite(dayAfter)
          ? dayAfter
          : rate
    subtotal += rate
    discount += Math.max(0, rate - discounted)

    const houses = Number(day?.housesLeft)
    const limit = Number(day?.roomLimit ?? roomLimit)
    if (Number.isFinite(houses)) cap = Math.min(cap, houses)
    if (Number.isFinite(limit) && limit > 0) cap = Math.min(cap, limit)
  }

  subtotal *= count
  discount *= count

  if (discount === 0 && hasDiscount && Number(discountValue) > 0) {
    const kind = String(discountType || '').toLowerCase()
    discount = kind.includes('percent')
      ? Math.round((subtotal * Number(discountValue)) / 100)
      : Number(discountValue)
  }

  const reserved = (cartLines || [])
    .filter((line) => {
      if (String(line?.packageId) !== String(packageId)) return false
      if (String(line?.roomId) !== String(roomId)) return false
      return staysOverlap(line.roomFromDate, line.roomToDate, checkIn, checkOut)
    })
    .reduce((sum, line) => sum + (Number(line.roomCount) || 0), 0)

  if (!Number.isFinite(cap)) cap = Number.POSITIVE_INFINITY
  const maxCottages = cap === Infinity ? count : Math.max(0, cap - reserved)
  const payable = Math.max(0, subtotal - discount)
  const nightCount = nights.length || 1
  const pricePerNight =
    nights.length > 0 && count > 0 ? payable / nights.length / count : Number(tariffPerDay) || 0

  return {
    nights: nightCount,
    nightDates: nights,
    subtotal,
    discount,
    payable,
    pricePerNight,
    maxCottages,
    summaryLabel: staySummary(nightCount, count, pricingTier?.numberOfPersonsAllowed),
  }
}

export function staySummary(nights, cottages, guests) {
  const nightCount = Math.max(1, Number(nights) || 1)
  const cottageCount = Math.max(1, Number(cottages) || 1)
  const guestCount = Math.max(1, Number(guests) || 1)
  return `${guestCount} Adult${guestCount === 1 ? '' : 's'} · ${cottageCount} Cottage${cottageCount === 1 ? '' : 's'} · ${nightCount} Night${nightCount === 1 ? '' : 's'}`
}

/** True when the cart holds only this booking selection. */
export function cartMatchesSelection(cart, selection) {
  const lines = cart?.lines || []
  const line = lines[0]
  if (!line || lines.length !== 1 || !selection?.roomId) return false
  const checkOut = dateOnly(selection.checkOut)
  return (
    String(line.packageId) === String(selection.packageId) &&
    String(line.roomId) === String(selection.roomId) &&
    dateOnly(line.roomFromDate) === dateOnly(selection.checkIn) &&
    dateOnly(line.roomToDate) === checkOut &&
    Number(line.noOfPersons) === Number(selection.guests) &&
    Number(line.roomCount) === Number(selection.cottages)
  )
}

export function cartHasOtherPackage(lines, packageId) {
  return (lines || []).some(
    (line) => line?.packageId != null && String(line.packageId) !== String(packageId),
  )
}
