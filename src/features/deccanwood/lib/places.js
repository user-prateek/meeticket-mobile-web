import { reverseGeocodeLatLng, shortNameFromFormattedAddress } from '../../../lib/geocode'
import { GOOGLE_MAPS_API_KEY, loadGoogleMaps } from '../../../lib/googleMaps'

let placesPromise = null

function abortError() {
  const err = new Error('Aborted')
  err.name = 'AbortError'
  return err
}

function assertNotAborted(signal) {
  if (signal?.aborted) throw abortError()
}

/** Load Places on top of the existing Maps JS loader. Does not change cab/map setup. */
export async function loadDeccanwoodPlaces() {
  if (!GOOGLE_MAPS_API_KEY) {
    throw new Error('Location search is unavailable')
  }
  const gmaps = await loadGoogleMaps()
  if (gmaps?.places?.AutocompleteService && gmaps?.places?.PlacesService) {
    return gmaps
  }
  if (placesPromise) return placesPromise

  placesPromise = (async () => {
    if (typeof gmaps.importLibrary === 'function') {
      await gmaps.importLibrary('places')
    }
    if (!gmaps?.places?.AutocompleteService || !gmaps?.places?.PlacesService) {
      placesPromise = null
      throw new Error('Location search is unavailable')
    }
    return gmaps
  })().catch((error) => {
    placesPromise = null
    throw error
  })

  return placesPromise
}

function placeLabel(name, address) {
  const shortName = String(name || '').trim()
  if (shortName) return shortName
  return shortNameFromFormattedAddress(address) || String(address || '').trim()
}

export async function reverseGeocodeDeccanwoodPlace(lat, lon, { signal } = {}) {
  assertNotAborted(signal)
  const result = await reverseGeocodeLatLng(lat, lon, { signal })
  if (!result) return null
  const address = String(result.address || '').trim()
  const name = String(result.shortName || '').trim() || placeLabel('', address)
  if (!name && !address) return null
  return {
    name: name || address,
    address: address || name,
    lat: Number(lat),
    lon: Number(lon),
    placeId: String(result.placeId || '').trim(),
  }
}

export async function searchDeccanwoodPlaces(query, { signal } = {}) {
  const input = String(query || '').trim()
  if (input.length < 2) return []
  assertNotAborted(signal)

  const gmaps = await loadDeccanwoodPlaces()
  assertNotAborted(signal)

  const service = new gmaps.places.AutocompleteService()
  const predictions = await new Promise((resolve, reject) => {
    const onAbort = () => reject(abortError())
    if (signal) signal.addEventListener('abort', onAbort, { once: true })
    service.getPlacePredictions(
      {
        input,
        componentRestrictions: { country: 'in' },
      },
      (results, status) => {
        if (signal) signal.removeEventListener('abort', onAbort)
        if (status === 'OK' || status === 'ZERO_RESULTS') {
          resolve(Array.isArray(results) ? results : [])
          return
        }
        reject(new Error('Could not load location suggestions'))
      },
    )
  })

  return predictions
    .map((row) => ({
      placeId: String(row.place_id || '').trim(),
      name: String(row.structured_formatting?.main_text || row.description || '').trim(),
      address: String(row.description || '').trim(),
    }))
    .filter((row) => row.placeId && (row.name || row.address))
}

export async function resolveDeccanwoodPlace(placeId, { signal } = {}) {
  const id = String(placeId || '').trim()
  if (!id) throw new Error('Select a location from the suggestions')
  assertNotAborted(signal)

  const gmaps = await loadDeccanwoodPlaces()
  assertNotAborted(signal)

  const host = document.createElement('div')
  const service = new gmaps.places.PlacesService(host)
  const place = await new Promise((resolve, reject) => {
    const onAbort = () => reject(abortError())
    if (signal) signal.addEventListener('abort', onAbort, { once: true })
    service.getDetails(
      {
        placeId: id,
        fields: ['place_id', 'name', 'formatted_address', 'geometry'],
      },
      (result, status) => {
        if (signal) signal.removeEventListener('abort', onAbort)
        if (status === 'OK' && result) {
          resolve(result)
          return
        }
        reject(new Error('Could not read the selected location'))
      },
    )
  })

  const lat = place.geometry?.location?.lat?.()
  const lon = place.geometry?.location?.lng?.()
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    throw new Error('Selected location is missing coordinates')
  }

  const address = String(place.formatted_address || '').trim()
  const name = placeLabel(place.name, address)
  return {
    name: name || address,
    address: address || name,
    lat,
    lon,
    placeId: String(place.place_id || id).trim(),
  }
}
