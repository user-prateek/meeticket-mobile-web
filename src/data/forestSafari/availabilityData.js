/**
 * Mock Availability API response — next 6 months of bookable dates per destination.
 * Keep ISO date strings so a real calendar API can drop in later.
 */

const DESTINATION_PRICES = {
  'dest-mrugavani': 1200,
  'dest-mahavir': 1200,
  'dest-sanjeevani': 1200,
  'dest-forestrek': 1200,
}

const WEEKEND_BUMP = {
  'dest-mrugavani': 200,
  'dest-mahavir': 150,
  'dest-sanjeevani': 0,
  'dest-forestrek': 300,
}

function toIso(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function buildSixMonthAvailability(startDate = new Date()) {
  const rows = []
  const start = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate())
  const end = new Date(start.getFullYear(), start.getMonth() + 6, 0)

  for (const destinationId of Object.keys(DESTINATION_PRICES)) {
    const base = DESTINATION_PRICES[destinationId]
    const bump = WEEKEND_BUMP[destinationId] || 0
    for (let cursor = new Date(start); cursor <= end; cursor.setDate(cursor.getDate() + 1)) {
      const day = cursor.getDay()
      const isWeekend = day === 0 || day === 6
      const iso = toIso(cursor)
      rows.push({
        id: `av-${destinationId}-${iso}`,
        destinationId,
        date: iso,
        price: base + (isWeekend ? bump : 0),
        available: true,
        slotsLeft: isWeekend ? 6 : 14,
      })
    }
  }

  return rows
}

export const availabilityData = buildSixMonthAvailability()
