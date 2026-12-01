/** Project a point onto a polyline and derive local bearing for bus markers. */

function toRad(deg) {
  return (deg * Math.PI) / 180
}

function toDeg(rad) {
  return (rad * 180) / Math.PI
}

export function haversineM(a, b) {
  const r = 6371000
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const lat1 = toRad(a.lat)
  const lat2 = toRad(b.lat)
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2
  return 2 * r * Math.asin(Math.min(1, Math.sqrt(h)))
}

export function bearingDeg(from, to) {
  const φ1 = toRad(from.lat)
  const φ2 = toRad(to.lat)
  const Δλ = toRad(to.lng - from.lng)
  const y = Math.sin(Δλ) * Math.cos(φ2)
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ)
  return (toDeg(Math.atan2(y, x)) + 360) % 360
}

export function normalizePath(path) {
  return (path || [])
    .map((p) => ({ lat: Number(p?.lat), lng: Number(p?.lng ?? p?.lon) }))
    .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng))
}

function projectOnSegment(point, a, b) {
  const ax = a.lng
  const ay = a.lat
  const bx = b.lng
  const by = b.lat
  const px = point.lng
  const py = point.lat
  const dx = bx - ax
  const dy = by - ay
  const len2 = dx * dx + dy * dy
  if (len2 === 0) return { point: { lat: a.lat, lng: a.lng }, t: 0 }
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2))
  return { point: { lat: ay + t * dy, lng: ax + t * dx }, t }
}

function interpolate(a, b, t) {
  return {
    lat: a.lat + (b.lat - a.lat) * t,
    lng: a.lng + (b.lng - a.lng) * t,
  }
}

/**
 * Snap `point` to the nearest location on `path`.
 * Heading falls back to the containing segment direction when look-ahead is unavailable.
 */
export function snapToRoute(point, path) {
  const pts = normalizePath(path)
  if (!point || pts.length === 0) return null
  if (pts.length === 1) {
    return {
      point: { lat: pts[0].lat, lng: pts[0].lng },
      heading: 0,
      distanceM: haversineM(point, pts[0]),
      index: 0,
      t: 0,
    }
  }

  let best = null
  for (let i = 0; i < pts.length - 1; i += 1) {
    const a = pts[i]
    const b = pts[i + 1]
    const projected = projectOnSegment(point, a, b)
    const distanceM = haversineM(point, projected.point)
    if (!best || distanceM < best.distanceM) {
      best = {
        point: projected.point,
        heading: bearingDeg(a, b),
        distanceM,
        index: i,
        t: projected.t,
      }
    }
  }
  return best
}

/**
 * Walk `aheadM` meters forward along `path` from segment `index` at parameter `t`.
 * Used so heading follows the upcoming path tangent on curves.
 */
export function pointAheadOnRoute(path, index, t, aheadM = 28) {
  const pts = normalizePath(path)
  if (pts.length === 0) return null
  if (pts.length === 1) return { lat: pts[0].lat, lng: pts[0].lng }

  const startIndex = Math.max(0, Math.min(index, pts.length - 2))
  const startT = Math.max(0, Math.min(1, Number(t) || 0))
  let cur = interpolate(pts[startIndex], pts[startIndex + 1], startT)
  let remaining = Math.max(0, Number(aheadM) || 0)
  if (remaining <= 0) return cur

  for (let i = startIndex; i < pts.length - 1; i += 1) {
    const end = pts[i + 1]
    const segLen = haversineM(cur, end)
    if (segLen < 1e-3) {
      cur = end
      continue
    }
    if (segLen >= remaining) {
      const u = remaining / segLen
      return interpolate(cur, end, u)
    }
    remaining -= segLen
    cur = end
  }
  return cur
}

/**
 * Orient a vehicle on a route polyline:
 * 1) nearest point on path
 * 2) heading = bearing from that point to a point slightly ahead along the path
 */
export function orientOnRoute(point, path, { lookAheadM = 28 } = {}) {
  const snap = snapToRoute(point, path)
  if (!snap) return null
  const ahead = pointAheadOnRoute(path, snap.index, snap.t, lookAheadM)
  if (!ahead) return snap
  if (haversineM(snap.point, ahead) < 0.75) return snap
  return {
    ...snap,
    heading: bearingDeg(snap.point, ahead),
    ahead,
  }
}
