/**
 * In-app map provider. Set `VITE_MAP_PROVIDER` at build/dev time.
 *
 *   osm    — OpenStreetMap tiles (Leaflet) + OSRM + Nominatim (default)
 *   google — Google Maps JS + Directions + Geocoder (paid after free cap)
 *
 * Livebus (2 flags only, independent of VITE_MAP_PROVIDER; defaults stay free):
 *   VITE_LIVEBUS_MAP_PROVIDER   — /livebus list map (osm | google)
 *   VITE_LIVEBUS_ROUTE_PROVIDER — /livebus/route polyline + TGSRTC ETA (osrm | google)
 *
 * Aliases for osm: openstreet, openstreetmap, leaflet
 * Aliases for google: gmaps, google-maps
 * Aliases for osrm: osm
 */

export const MAP_PROVIDERS = {
  GOOGLE: 'google',
  OSM: 'osm',
}

export const ROUTE_ROUTERS = {
  GOOGLE: 'google',
  OSRM: 'osrm',
}

function normalizeProvider(value) {
  const raw = String(value || '')
    .trim()
    .toLowerCase()
  if (raw === 'google' || raw === 'gmaps' || raw === 'google-maps') {
    return MAP_PROVIDERS.GOOGLE
  }
  return MAP_PROVIDERS.OSM
}

function normalizeRouter(value) {
  const raw = String(value || '')
    .trim()
    .toLowerCase()
  if (raw === 'google' || raw === 'gmaps' || raw === 'google-maps') {
    return ROUTE_ROUTERS.GOOGLE
  }
  return ROUTE_ROUTERS.OSRM
}

function hasGoogleMapsKey() {
  return Boolean(String(import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim())
}

export const MAP_PROVIDER = normalizeProvider(
  import.meta.env.VITE_MAP_PROVIDER || MAP_PROVIDERS.OSM,
)

export function isOsmMap() {
  return MAP_PROVIDER === MAP_PROVIDERS.OSM
}

export function isGoogleMap() {
  return MAP_PROVIDER === MAP_PROVIDERS.GOOGLE
}

/** Query value for journey `live_distance_provider`: google | osrm */
export function liveDistanceProvider() {
  return isGoogleMap() ? 'google' : 'osrm'
}

export function isMapConfigured() {
  if (isOsmMap()) return true
  return hasGoogleMapsKey()
}

/** Screen 1 — `/livebus` list map. Default osm. */
export function liveBusListMapProvider() {
  return normalizeProvider(import.meta.env.VITE_LIVEBUS_MAP_PROVIDER || MAP_PROVIDERS.OSM)
}

export function isLiveBusListMapGoogle() {
  return liveBusListMapProvider() === MAP_PROVIDERS.GOOGLE && hasGoogleMapsKey()
}

/**
 * Screen 2 — `/livebus/route` polyline + TGSRTC `eta_provider`.
 * Default osrm (canvas stays Leaflet/OSM).
 */
export function liveBusRouteProvider() {
  return normalizeRouter(import.meta.env.VITE_LIVEBUS_ROUTE_PROVIDER || ROUTE_ROUTERS.OSRM)
}

export function isLiveBusRouteRouterGoogle() {
  return liveBusRouteProvider() === ROUTE_ROUTERS.GOOGLE && hasGoogleMapsKey()
}

/** Same as route provider — TGSRTC nearby / vehicle ETA. */
export function liveBusEtaProvider() {
  return liveBusRouteProvider()
}

/** Preload map SDKs used by cab and/or livebus. */
export function preloadMap() {
  const needGoogle = isGoogleMap() || isLiveBusListMapGoogle() || isLiveBusRouteRouterGoogle()
  const needOsm = isOsmMap() || !isLiveBusListMapGoogle()
  if (needOsm) {
    import('./osmMaps').then((mod) => mod.preloadOsmMaps()).catch(() => {})
  }
  if (needGoogle) {
    import('./googleMaps').then((mod) => mod.preloadGoogleMaps()).catch(() => {})
  }
}
