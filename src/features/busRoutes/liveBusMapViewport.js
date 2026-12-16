/**
 * /livebus list-map viewport rules:
 * - Center on trip `from` (not device GPS)
 * - Initial fit: nearest 4–5 buses within VIEWPORT_MAX_M of from
 * - Manual zoom allowed but clamped (Telangana city scale — no continents)
 */

export const VIEWPORT_BUS_COUNT = 5
/** Ignore buses farther than this when choosing the initial zoom. */
export const VIEWPORT_MAX_M = 4000
/** Initial autofit zoom range (from-centered). */
export const FIT_MAX_ZOOM = 17
export const FIT_MIN_ZOOM = 14
/** User pinch/scroll clamp — city/metro, not country/world. */
export const MAP_MAX_ZOOM = 18
export const MAP_MIN_ZOOM = 11

export function metersBetween(a, b) {
  const dLat = (Number(a.lat) - Number(b.lat)) * 111320
  const dLng =
    (Number(a.lng) - Number(b.lng)) *
    111320 *
    Math.max(Math.cos((Number(a.lat) * Math.PI) / 180), 0.2)
  return Math.hypot(dLat, dLng)
}

/**
 * Nearest N buses to `origin` (trip from), capped by VIEWPORT_MAX_M.
 * `pinFor` optional: (bus, index, buses) => { lat, lng }.
 */
export function nearestBusesForViewport(buses, origin, { count = VIEWPORT_BUS_COUNT, maxM = VIEWPORT_MAX_M, pinFor } = {}) {
  const usable = (buses || []).filter(
    (bus) => Number.isFinite(Number(bus.lat)) && Number.isFinite(Number(bus.lng)),
  )
  if (!usable.length || !origin) return []
  return usable
    .map((bus, index) => {
      const pin = pinFor ? pinFor(bus, index, usable) : { lat: Number(bus.lat), lng: Number(bus.lng) }
      return { bus, pin, d: metersBetween(pin, origin) }
    })
    .filter((row) => row.d <= maxM)
    .sort((a, b) => a.d - b.d)
    .slice(0, Math.min(count, usable.length))
}
