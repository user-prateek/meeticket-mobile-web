import { mockParkData } from './mockParkData'
import { mockParkDistances } from './mockParkDistances'
import { mockParkRatings } from './mockParkRatings'

/**
 * Single swap point for future API wiring.
 * Replace each getter body with a fetch; keep return shapes compatible with mergeParkData.
 */
export function getParkListing() {
  return mockParkData
}

export function getParkRatings() {
  return mockParkRatings
}

export function getParkDistances() {
  return mockParkDistances
}
