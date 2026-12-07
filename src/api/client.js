function headers(extra = {}) {
  return {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    ...extra,
  }
}

function toQuery(payload = {}) {
  return Object.entries(payload)
    .filter(([, value]) => value != null && value !== '')
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join('&')
}

function readApiErrorMessage(data) {
  if (data == null) return null
  if (typeof data === 'string') {
    const text = data.trim()
    return text && text !== '[object Object]' ? text : null
  }
  if (typeof data !== 'object') return null

  const detail = data.detail
  if (typeof detail === 'string' && detail.trim()) return detail.trim()
  if (detail && typeof detail === 'object' && !Array.isArray(detail)) {
    const nested = detail.message || detail.error || detail.errorMessage
    if (typeof nested === 'string' && nested.trim()) return nested.trim()
  }
  if (Array.isArray(detail) && detail[0]) {
    const first = detail[0]
    const fromList =
      typeof first === 'string' ? first : first?.msg || first?.message || first?.error
    if (typeof fromList === 'string' && fromList.trim()) return fromList.trim()
  }

  const direct = data.error || data.errorMessage || data.message || data.msg
  if (typeof direct === 'string' && direct.trim() && direct !== '[object Object]') {
    return direct.trim()
  }
  return null
}

/**
 * GET — `url` should already end with `?` (see urls in config).
 * `payload` object becomes query params.
 */
export async function GetRequest(url, payload = {}, { signal, headers: extraHeaders } = {}) {
  let response
  try {
    response = await fetch(url + toQuery(payload), {
      method: 'GET',
      headers: headers(extraHeaders),
      signal,
    })
  } catch (error) {
    if (error?.name === 'AbortError') throw error
    const err = new Error(
      error?.message?.includes('Failed to fetch')
        ? 'Network error — check CORS or API availability'
        : error?.message || 'Network request failed',
    )
    err.cause = error
    throw err
  }

  const text = await response.text()
  let data = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    data = text?.trim() ? text.trim() : null
  }

  if (!response.ok) {
    const apiMessage = readApiErrorMessage(data)
    const message =
      apiMessage ||
      (typeof data === 'string' && data) ||
      text?.slice(0, 200) ||
      `Request failed (${response.status})`
    const err = new Error(message)
    err.status = response.status
    err.body = data
    throw err
  }

  // Empty 2xx body — treat as null rather than JSON.parse crash.
  if (!text) return null
  if (data !== null && typeof data === 'object') return data
  try {
    return JSON.parse(text)
  } catch {
    return data
  }
}

/**
 * POST — sends `payload` as JSON body.
 * Pass `headers` for partner auth (e.g. Refex client-id / client-secret).
 *
 * MeeTicket Integration API: HTTP status is the outcome. Failure body shape:
 *   { response: null, error: "<message>", code: null }
 */
export async function PostRequest(
  url,
  payload = {},
  { signal, headers: extraHeaders, noBody = false, method = 'POST' } = {},
) {
  const verb = String(method || 'POST').toUpperCase()
  let response
  try {
    response = await fetch(url, {
      method: verb,
      headers: noBody
        ? { Accept: 'application/json', ...extraHeaders }
        : headers(extraHeaders),
      body: noBody ? undefined : JSON.stringify(payload),
      signal,
    })
  } catch (error) {
    if (error?.name === 'AbortError') throw error
    const err = new Error(
      error?.message?.includes('Failed to fetch')
        ? 'Network error — check CORS or API availability'
        : error?.message || 'Network request failed',
    )
    err.cause = error
    throw err
  }

  const text = await response.text()
  let data = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    data = null
  }

  if (!response.ok) {
    const apiMessage = readApiErrorMessage(data)
    const missing =
      data && typeof data === 'object' && data.data?.missingFields
        ? ` — ${JSON.stringify(data.data.missingFields)}`
        : ''
    const validation =
      data && typeof data === 'object' && data.errors
        ? ` — ${JSON.stringify(data.errors)}`
        : ''
    const message =
      apiMessage ||
      text?.slice(0, 200) ||
      (response.status === 400 && !text
        ? 'Bad request (empty body — often caused by an unexpected Authorization header)'
        : `Request failed (${response.status})`)
    const err = new Error(`${message}${missing}${validation}`)
    err.status = response.status
    err.body = data
    throw err
  }

  return data
}
