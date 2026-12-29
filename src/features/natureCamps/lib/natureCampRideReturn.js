const RIDE_RETURN_KEY = 'nc:ride-return:v1'

function isSuccessPath(path) {
  return /^\/nature-camps\/[^/?]+\/success(\?|$)/.test(path)
}

export function rememberNatureCampRideReturn(path) {
  const next = String(path || '').trim()
  if (!isSuccessPath(next)) return
  try {
    sessionStorage.setItem(RIDE_RETURN_KEY, next)
  } catch {
    /* ignore */
  }
}

export function peekNatureCampRideReturn() {
  try {
    const value = String(sessionStorage.getItem(RIDE_RETURN_KEY) || '').trim()
    return isSuccessPath(value) ? value : ''
  } catch {
    return ''
  }
}

export function clearNatureCampRideReturn() {
  try {
    sessionStorage.removeItem(RIDE_RETURN_KEY)
  } catch {
    /* ignore */
  }
}
