const RETURN_KEY = 'dw:ride-return:v1'

function readCoord(value) {
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

export function forestSuccessPath(orderId) {
  const id = String(orderId || '').trim()
  return id
    ? `/deccanwood-view/success?orderId=${encodeURIComponent(id)}`
    : '/deccanwood-view/success'
}

/** Remember where /ride back should return. RidePage itself stays unchanged. */
export function rememberDeccanwoodRideReturn(path) {
  const next = String(path || '').trim()
  if (!next.startsWith('/deccanwood-view/success')) return
  try {
    sessionStorage.setItem(RETURN_KEY, next)
  } catch {
    /* ignore */
  }
}

export function peekDeccanwoodRideReturn() {
  try {
    const value = String(sessionStorage.getItem(RETURN_KEY) || '').trim()
    return value.startsWith('/deccanwood-view/success') ? value : ''
  } catch {
    return ''
  }
}

export function clearDeccanwoodRideReturn() {
  try {
    sessionStorage.removeItem(RETURN_KEY)
  } catch {
    /* ignore */
  }
}

export function buildDeccanwoodRidePath({
  fromLat,
  fromLon,
  toLat,
  toLon,
  from,
  to,
  mobile,
} = {}) {
  const originLat = readCoord(fromLat)
  const originLon = readCoord(fromLon)
  const destLat = readCoord(toLat)
  const destLon = readCoord(toLon)
  if (originLat == null || originLon == null || destLat == null || destLon == null) {
    throw new Error('Pickup and drop coordinates are required')
  }

  const params = new URLSearchParams()
  params.set('from_lat', String(originLat))
  params.set('from_lon', String(originLon))
  params.set('to_lat', String(destLat))
  params.set('to_lon', String(destLon))
  const fromName = String(from || '').trim()
  const toName = String(to || '').trim()
  const phone = String(mobile || '').trim()
  if (fromName) params.set('from', fromName)
  if (toName) params.set('to', toName)
  if (phone) params.set('mobile', phone)
  return `/ride?${params.toString()}`
}
