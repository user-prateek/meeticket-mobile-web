/** Filter chips shown on the landing page. */
export const PARK_FILTERS = [
  { id: 'all', label: 'All Experiences' },
  { id: 'jeep', label: 'Jeep Safaris' },
  { id: 'night', label: 'Night Trails' },
]

/**
 * Client-side search + category filter over merged park rows.
 */
export function filterParks(parks, { query = '', category = 'all' } = {}) {
  const normalizedQuery = String(query || '').trim().toLowerCase()

  return parks.filter((park) => {
    const matchesCategory =
      category === 'all' || (park.filterTags || []).includes(category)

    if (!matchesCategory) return false
    if (!normalizedQuery) return true

    return `${park.parkName || ''} ${park.displayName || ''} ${park.name || ''}`
      .toLowerCase()
      .includes(normalizedQuery)
  })
}

export function formatParkPrice(price) {
  const value = Number(price)
  if (!Number.isFinite(value)) return '—'
  return `₹${value}`
}

export function formatReviewLabel(rating, reviewCount, { compact = false } = {}) {
  if (rating == null) return '—'
  if (compact || reviewCount == null) return String(rating)
  const suffix = reviewCount >= 100 ? `${reviewCount}+` : String(reviewCount)
  return `${rating} (${suffix} reviews)`
}
