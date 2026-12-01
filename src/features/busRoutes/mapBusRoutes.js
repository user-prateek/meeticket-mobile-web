const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'ordinary', label: 'Ordinary' },
  { id: 'deluxe', label: 'Deluxe' },
  { id: 'ac', label: 'AC' },
]

export const BUS_ROUTE_FILTERS = FILTERS

function titleWord(word) {
  const raw = String(word || '').trim()
  if (!raw) return ''
  const letters = raw.replace(/[^A-Za-z]/g, '')
  const isUpper = letters && letters === letters.toUpperCase()
  const isLower = letters && letters === letters.toLowerCase()
  if (isUpper && letters.length <= 4) return raw
  if (!isUpper && !isLower) return raw
  const text = raw.toLowerCase()
  return text.charAt(0).toUpperCase() + text.slice(1)
}

export function titleLabel(value) {
  return String(value || '')
    .trim()
    .split(/\s+/)
    .map(titleWord)
    .join(' ')
}

function routeParts(routeName) {
  return String(routeName || '')
    .split('-')
    .map((part) => part.trim())
    .filter(Boolean)
}

export function routeCode(routeName) {
  return routeParts(routeName)[0] || ''
}

const SERVICE_TOKENS = new Set([
  'SILVER',
  'GOLD',
  'METRO',
  'EXPRESS',
  'ORDINARY',
  'DELUXE',
  'AC',
  'SUPER',
  'LUXURY',
  'GARUDA',
])

function placeName(value) {
  return String(value || '')
    .split(/[\s/]+/)
    .filter((part) => part && !SERVICE_TOKENS.has(part.toUpperCase()))
    .filter((part) => part.length > 3 || !/^[A-Z0-9]+$/.test(part))
    .map(titleWord)
    .join(' ')
}

/** "10K/J-SILVER-JAGATHGIRIGUTTA-TO-SECUNDERABAD" → "Jagathgirigutta → Secunderabad" */
export function routeCorridor(routeName) {
  const parts = routeParts(routeName)
  const toAt = parts.findIndex((part) => part.toUpperCase() === 'TO')
  let from = ''
  let to = ''
  if (toAt > 0 && toAt < parts.length - 1) {
    from = placeName(parts.slice(1, toAt).join(' '))
    to = placeName(parts.slice(toAt + 1).join(' '))
  } else {
    const inline = parts.slice(1).join(' ').match(/^(.*?)\s+TO\s+(.*)$/i)
    if (inline) {
      from = placeName(inline[1])
      to = placeName(inline[2])
    }
  }
  if (!from || !to) return ''
  return `${from} → ${to}`
}

export function formatDistance(meters) {
  const n = Number(meters)
  if (!Number.isFinite(n) || n <= 0) return ''
  if (n < 1000) return `${Math.round(n)} m`
  const km = n / 1000
  return `${km >= 10 ? Math.round(km) : km.toFixed(1)} km`
}

export function serviceClassId(category) {
  const key = String(category || '').toUpperCase()
  if (!key) return 'other'
  if (key.includes('DELUXE')) return 'deluxe'
  if (key.includes('ORDINARY')) return 'ordinary'
  if (/\bAC\b/.test(key) || key.includes('A/C')) return 'ac'
  // Live nearby-buses often returns METRO EXPRESS / EXPRESS — treat as ordinary class.
  if (key.includes('EXPRESS') || key.includes('METRO')) return 'ordinary'
  return 'other'
}

function readFare(option) {
  const amount = Number(option?.fare)
  return Number.isFinite(amount) && amount > 0 ? Math.round(amount) : null
}

function fareChoices(leg) {
  const options = Array.isArray(leg?.fare_options) ? leg.fare_options : []
  return options
    .map((option) => {
      const fareInr = readFare(option)
      if (!fareInr) return null
      const routes = Array.isArray(option.routes) ? option.routes : []
      const matched =
        routes.find((route) => route?.chalo_route_id === leg?.route_id) || routes[0] || null
      const category = String(matched?.service_category || '').trim()
      return {
        fareInr,
        category: titleLabel(category),
        classId: serviceClassId(category),
      }
    })
    .filter(Boolean)
}

function clockLabel(value) {
  const [hour, minute] = String(value || '').split(':').map(Number)
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return ''
  const now = new Date()
  const nowMin = now.getHours() * 60 + now.getMinutes()
  let diff = hour * 60 + minute - nowMin
  if (diff < 0) diff += 24 * 60
  if (diff <= 90) return `${diff} Min`
  const stamp = new Date()
  stamp.setHours(hour, minute, 0, 0)
  return stamp
    .toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })
    .replace(/\s/g, ' ')
}

function pickFare(choices, filterId) {
  const pool = filterId && filterId !== 'all' ? choices.filter((choice) => choice.classId === filterId) : choices
  if (!pool.length) return null
  return pool.reduce((best, choice) => (choice.fareInr < best.fareInr ? choice : best))
}

export function mapBusRouteCards(list) {
  const items = Array.isArray(list) ? list : []
  return items
    .map((item, index) => {
      const legs = Array.isArray(item?.legs) ? item.legs : []
      const first = legs[0]
      const last = legs[legs.length - 1]
      if (!first) return null
      const choices = legs.flatMap((leg) => fareChoices(leg))
      const routeName = first.route_name || ''
      return {
        id: String(item.itinerary_id || first.trip_id || index),
        code: routeCode(routeName) || 'Bus',
        from: titleLabel(first.from_stop_name || first.from_stage_name || item.origin_stop_name),
        to: titleLabel(last?.to_stop_name || last?.to_stage_name || item.destination_stop_name),
        corridor: routeCorridor(routeName),
        departLabel: clockLabel(first.depart_time || item.depart_time),
        scheduled: Boolean(first.depart_time || item.depart_time),
        routeId: first.route_id || '',
        tripId: first.trip_id || '',
        originStopId: first.from_stop_id || item.origin_stop_id || '',
        destinationStopId: last?.to_stop_id || item.destination_stop_id || '',
        choices,
      }
    })
    .filter(Boolean)
}

const BUS_COLORS = ['#2f6bff', '#e11d2e', '#16a34a', '#eab308', '#7c3aed', '#f97316', '#0ea5e9', '#111827']

function coord(value) {
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

function busColor(key, index) {
  const raw = String(key || '')
  if (!raw) return BUS_COLORS[index % BUS_COLORS.length]
  let hash = 0
  for (let i = 0; i < raw.length; i += 1) hash = (hash * 31 + raw.charCodeAt(i)) >>> 0
  return BUS_COLORS[hash % BUS_COLORS.length]
}

/** Degrees clockwise from north [0, 360). */
export function routeHeading(fromLat, fromLng, toLat, toLng) {
  if (![fromLat, fromLng, toLat, toLng].every((n) => Number.isFinite(n))) return 0
  const fromLatRad = (fromLat * Math.PI) / 180
  const toLatRad = (toLat * Math.PI) / 180
  const deltaLng = ((toLng - fromLng) * Math.PI) / 180
  const y = Math.sin(deltaLng) * Math.cos(toLatRad)
  const x =
    Math.cos(fromLatRad) * Math.sin(toLatRad) -
    Math.sin(fromLatRad) * Math.cos(toLatRad) * Math.cos(deltaLng)
  return (((Math.atan2(y, x) * 180) / Math.PI) + 360) % 360
}

const HEADING_MIN_M = 8

function crumbPoint(row) {
  const lat = coord(row?.lat)
  const lng = coord(row?.lon ?? row?.lng)
  if (lat == null || lng == null) return null
  const time = row?.time || row?.timestamp || ''
  const ms = Date.parse(String(time).includes('T') ? String(time) : String(time).replace(' ', 'T'))
  return {
    lat,
    lng,
    ms: Number.isFinite(ms) ? ms : null,
  }
}

function approxMeters(a, b) {
  const dLat = (a.lat - b.lat) * 111320
  const dLng =
    (a.lng - b.lng) * 111320 * Math.max(Math.cos((a.lat * Math.PI) / 180), 0.2)
  return Math.hypot(dLat, dLng)
}

/**
 * nearby-buses `recent_positions` (no path trail drawn):
 * - current pin = newest crumb (by `time` when present, else last index)
 * - heading = older → newer travel bearing
 * - single crumb → pin only, no triangle (direction unknown)
 */
export function liveSpotFromRecentPositions(positions) {
  const crumbs = (Array.isArray(positions) ? positions : [])
    .map(crumbPoint)
    .filter(Boolean)
  if (!crumbs.length) return null

  const timed = crumbs.filter((row) => row.ms != null)
  const ordered =
    timed.length >= 2
      ? [...crumbs].sort((a, b) => (a.ms ?? 0) - (b.ms ?? 0))
      : crumbs

  const latest = ordered[ordered.length - 1]
  if (!latest) return null

  let heading = null
  if (ordered.length >= 2) {
    for (let i = ordered.length - 2; i >= 0; i -= 1) {
      const from = ordered[i]
      if (approxMeters(from, latest) < HEADING_MIN_M) continue
      heading = routeHeading(from.lat, from.lng, latest.lat, latest.lng)
      break
    }
    if (heading == null) {
      const from = ordered[0]
      if (from.lat !== latest.lat || from.lng !== latest.lng) {
        heading = routeHeading(from.lat, from.lng, latest.lat, latest.lng)
      }
    }
  }

  return { lat: latest.lat, lng: latest.lng, heading }
}

/**
 * One `/nearby-buses` row → list card and map pin.
 * show_all may omit boarding/destination until API fills them — still list the bus.
 * filter_by_destination=false may omit destination_stop (any alight).
 * Map pin: recent_positions[last] (+ trail heading) → vehicle lat → boarding.
 */
export function mapNearbyBus(
  item,
  index = 0,
  { showAll = false, filterByDestination = true } = {},
) {
  const board = item?.boarding_stop || null
  const dest = item?.destination_stop || null
  const vehicleId = String(item?.vehicle_id || '')
  if (!vehicleId && !item?.trip_id && !item?.chalo_route_id) return null
  if (!showAll && !board?.stop_id) return null

  const fare = Number(item?.fare)
  const etaRaw = item?.eta_minutes
  const eta = etaRaw == null || etaRaw === '' ? NaN : Number(etaRaw)
  const distanceM = Number(item?.distance_m)
  const recentPositions = (Array.isArray(item?.recent_positions) ? item.recent_positions : [])
    .map((row) => {
      const plat = coord(row?.lat)
      const plng = coord(row?.lon ?? row?.lng)
      if (plat == null || plng == null) return null
      return { lat: plat, lng: plng }
    })
    .filter(Boolean)
  const live = liveSpotFromRecentPositions(item?.recent_positions)
  const vehicleLat =
    live?.lat ??
    coord(item?.lat) ??
    coord(item?.vehicle_lat) ??
    coord(item?.current_lat)
  const vehicleLng =
    live?.lng ??
    coord(item?.lon) ??
    coord(item?.lng) ??
    coord(item?.vehicle_lon) ??
    coord(item?.current_lon)
  const boardLat = coord(board?.stop_lat)
  const boardLng = coord(board?.stop_lon)
  const lat = vehicleLat ?? boardLat
  const lng = vehicleLng ?? boardLng
  const hasVehicleGps =
    live != null ||
    (coord(item?.lat) ?? coord(item?.vehicle_lat) ?? coord(item?.current_lat)) != null
  const positionSource = hasVehicleGps ? 'vehicle' : boardLat != null ? 'boarding' : null
  const destLat = coord(dest?.stop_lat)
  const destLng = coord(dest?.stop_lon)
  const category = titleLabel(item?.service_category)
  const fareInr = Number.isFinite(fare) && fare > 0 ? Math.round(fare) : null
  const classId = serviceClassId(item?.service_category)
  const etaMinutes = Number.isFinite(eta) && eta >= 0 ? Math.round(eta) : null
  const id = vehicleId || String(item?.trip_id || index)
  // Prefer GPS trail heading; else aim pin toward alighting / destination stop.
  const trailHeading = Number.isFinite(live?.heading) ? live.heading : null
  const fallHeading =
    lat != null &&
    lng != null &&
    destLat != null &&
    destLng != null &&
    (lat !== destLat || lng !== destLng)
      ? routeHeading(lat, lng, destLat, destLng)
      : null
  const heading = trailHeading ?? fallHeading
  // API: origin/destination = full bus route; fromstop/tostop = board/alight.
  const origin = titleLabel(item?.origin)
  const destination = titleLabel(item?.destination)
  const fromStop =
    titleLabel(item?.fromstop ?? item?.from_stop) ||
    titleLabel(board?.stop_name) ||
    'Bus'
  const toStop =
    titleLabel(item?.tostop ?? item?.to_stop) ||
    titleLabel(dest?.stop_name) ||
    (showAll ? 'Active' : 'Any destination')
  return {
    id,
    vehicleId,
    tripId: String(item?.trip_id || ''),
    routeId: String(item?.chalo_route_id || ''),
    routeName: String(item?.route_name || ''),
    code: routeCode(item?.route_name) || String(item?.route_code || '') || 'Bus',
    origin,
    destination,
    fromStop,
    toStop,
    /** @deprecated use fromStop / toStop / origin / destination */
    from: fromStop,
    to: toStop,
    corridor: origin && destination ? `${origin} → ${destination}` : '',
    originStopId: String(board?.stop_id || item?.from_stop_id || ''),
    destinationStopId: String(dest?.stop_id || item?.to_stop_id || ''),
    lat,
    lng,
    destLat,
    destLng,
    /** Prefer recent_positions[last]; else boarding stop until GPS lands in nearby. */
    positionSource,
    /** GPS crumbs (older → newer) for map path-tangent heading on list map. */
    recentPositions,
    heading,
    showDirection: heading != null,

    fareInr,
    distanceM: Number.isFinite(distanceM) && distanceM > 0 ? distanceM : null,
    distanceLabel: formatDistance(distanceM),
    etaMinutes,
    departLabel: (() => {
      if (etaMinutes != null) return `${etaMinutes} Min`
      const raw = String(item?.depart_time || item?.departLabel || '').trim()
      if (!raw) return ''
      // Already a display clock ("12:31 PM") — keep as-is.
      if (/[ap]m/i.test(raw)) return raw
      return clockLabel(raw) || ''
    })(),
    scheduled: Boolean(item?.depart_time && etaMinutes == null),
    category,
    color: busColor(id, index),
    choices: fareInr ? [{ fareInr, category, classId }] : [],
    showAll: Boolean(showAll),
    filterByDestination: Boolean(filterByDestination),
    /**
     * Dest stop is required for ETA in the default mode.
     * show_all / filter_by_destination=false often omit destination_stop — still
     * allow View Route when we have a boarding stop to seed the ETA call.
     */
    canOpenRoute: Boolean(
      vehicleId &&
        (dest?.stop_id ||
          ((showAll || !filterByDestination) && board?.stop_id)),
    ),
  }
}

export function cardForFilter(card, filterId) {
  if (filterId !== 'all') {
    const fare = pickFare(card.choices, filterId)
    // No fare_options on show_all — filter by service class id instead.
    if (!fare && serviceClassId(card.category) !== filterId) return null
    if (fare) {
      return {
        ...card,
        fareInr: fare.fareInr,
        category: fare.category || card.category || '',
      }
    }
  }
  const shown = card.choices[0] || null
  return {
    ...card,
    fareInr: shown?.fareInr ?? card.fareInr ?? null,
    category: shown?.category || card.category || '',
  }
}
