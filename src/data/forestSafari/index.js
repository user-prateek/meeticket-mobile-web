import { availabilityData } from './availabilityData'
import { cottagesData, DETAIL_AMENITIES, MAP_LEGEND } from './cottagesData'
import {
  destinationsData,
  DESTINATION_CATEGORIES,
  DESTINATION_FACILITIES,
  adventureHeroImage,
  adventureHeroThumbs,
} from './destinationsData'
import { packagesData } from './packagesData'

/**
 * Single swap point for future API wiring.
 * Replace getter bodies with fetches; keep return shapes stable for the UI.
 */
export function getDestinations() {
  return destinationsData
}

export function getPackages() {
  return packagesData
}

export function getAvailability() {
  return availabilityData
}

export function getCottages() {
  return cottagesData
}

export function getAdventureHeroImage() {
  return adventureHeroImage
}

export function getAdventureHeroThumbs() {
  return adventureHeroThumbs
}

export { DESTINATION_CATEGORIES, DESTINATION_FACILITIES, DETAIL_AMENITIES, MAP_LEGEND }

/**
 * Join destinations with availability + packages for list rendering.
 * Mirrors how a BFF might hydrate a listing payload.
 */
export function getDestinationListing() {
  const packagesByDestination = groupBy(packagesData, 'destinationId')
  const availabilityByDestination = groupBy(availabilityData, 'destinationId')

  return destinationsData.map((destination) => ({
    ...destination,
    packages: packagesByDestination[destination.id] || [],
    availability: (availabilityByDestination[destination.id] || []).filter((row) => row.available),
  }))
}

export function getDestinationDetail(destinationId) {
  const listing = getDestinationListing().find((row) => row.id === destinationId)
  if (!listing) return null
  const cottages = cottagesData.filter((row) => row.destinationId === destinationId)
  return {
    ...listing,
    cottages,
    amenities: DETAIL_AMENITIES,
    mapLegend: MAP_LEGEND,
    rating: 4.6,
    reviewCount: 320,
    galleryCount: 10,
  }
}

function groupBy(rows, key) {
  return rows.reduce((acc, row) => {
    const id = row[key]
    if (!acc[id]) acc[id] = []
    acc[id].push(row)
    return acc
  }, {})
}
