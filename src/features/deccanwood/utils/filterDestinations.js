import { DESTINATION_FACILITIES } from '../../../data/forestSafari'

const FACILITY_LABEL_BY_ID = Object.fromEntries(
  DESTINATION_FACILITIES.map((item) => [item.id, item.label]),
)

/**
 * Client-side search (name + location) and facility category filter.
 */
export function filterDestinations(destinations, { query = '', category = 'all' } = {}) {
  const normalizedQuery = String(query || '').trim().toLowerCase()

  return destinations.filter((destination) => {
    const facilities = destination.facilities || []
    const matchesCategory = category === 'all' || facilities.includes(category)
    if (!matchesCategory) return false
    if (!normalizedQuery) return true

    const haystack = [
      destination.name,
      destination.description,
      destination.location?.area,
      destination.location?.district,
      destination.location?.label,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()

    return haystack.includes(normalizedQuery)
  })
}

export function formatDestinationPrice(price) {
  const value = Number(price)
  if (!Number.isFinite(value)) return '—'
  return `₹${value}`
}

export function facilityLabel(facilityId) {
  return FACILITY_LABEL_BY_ID[facilityId] || facilityId
}

/** Parse ISO date → weekday / day+month / month label for the date strip. */
export function formatAvailabilityDate(isoDate) {
  const date = new Date(`${isoDate}T12:00:00`)
  if (Number.isNaN(date.getTime())) {
    return {
      weekday: '—',
      dayMonth: '—',
      dateLabel: '—',
      monthLabel: '—',
      monthYear: '—',
      year: '',
    }
  }

  const weekday = date.toLocaleDateString('en-IN', { weekday: 'short' })
  const day = date.getDate()
  const monthShort = date.toLocaleDateString('en-IN', { month: 'short' })
  const year = String(date.getFullYear())

  return {
    weekday,
    dayMonth: `${day} ${monthShort}`,
    dateLabel: `${weekday} ${day} ${monthShort}`,
    monthLabel: monthShort,
    monthYear: `${monthShort} ${year}`,
    year,
  }
}

export function mapsUrlForDestination(destination) {
  const lat = destination?.location?.lat
  const lng = destination?.location?.lng
  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`
  }
  const query = encodeURIComponent(destination?.location?.label || destination?.name || '')
  return `https://www.google.com/maps/search/?api=1&query=${query}`
}
