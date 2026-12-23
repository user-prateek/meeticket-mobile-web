import { getAppContext } from '../../../lib/appContext'
import { GOTO_HOME_PATH } from '../../../lib/appContext'

const MODULE = 'deccanwood'

/** True when this page was opened from the native WebView. */
export function isNativeWebView() {
  const src = String(getAppContext().src || '').toLowerCase()
  if (src === 'android' || src === 'ios') return true
  if (typeof window === 'undefined') return false
  const params = new URLSearchParams(window.location.search)
  const fromUrl = String(params.get('src') || '').toLowerCase()
  return fromUrl === 'android' || fromUrl === 'ios'
}

/**
 * Send a JSON event to the native app.
 * Android / iOS: JavascriptChannel named MeeTicketBridge.
 */
export function postNativeMessage(payload) {
  if (typeof window === 'undefined') return
  const message = { module: MODULE, ...payload }
  const json = JSON.stringify(message)
  try {
    if (window.MeeTicketBridge && typeof window.MeeTicketBridge.postMessage === 'function') {
      window.MeeTicketBridge.postMessage(json)
      return
    }
  } catch {
    /* channel may be unavailable in a normal browser */
  }
  try {
    const iosChannel = window.webkit?.messageHandlers?.MeeTicketBridge
    if (iosChannel && typeof iosChannel.postMessage === 'function') {
      iosChannel.postMessage(json)
    }
  } catch {
    /* ignore */
  }
  try {
    if (window.ReactNativeWebView && typeof window.ReactNativeWebView.postMessage === 'function') {
      window.ReactNativeWebView.postMessage(json)
    }
  } catch {
    /* ignore */
  }
}

export function notifyBookingResult({
  status,
  orderId = '',
  bookingId = '',
  paymentStatus = '',
} = {}) {
  postNativeMessage({
    type: 'BOOKING_RESULT',
    status: String(status || ''),
    orderId: String(orderId || ''),
    bookingId: String(bookingId || ''),
    paymentStatus: String(paymentStatus || ''),
  })
}

export function notifySessionExpired() {
  postNativeMessage({ type: 'SESSION_EXPIRED' })
}

export function notifyClose() {
  postNativeMessage({ type: 'CLOSE' })
}

/** Hub / auth back: close the native WebView, otherwise stay in the web app. */
export function leaveDeccanwood(navigate) {
  if (isNativeWebView()) {
    notifyClose()
    navigate(GOTO_HOME_PATH, { replace: true })
    return
  }
  if (typeof window !== 'undefined' && window.history.length > 1) {
    navigate(-1)
    return
  }
  navigate('/')
}
