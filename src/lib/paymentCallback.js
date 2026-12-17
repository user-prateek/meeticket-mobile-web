import { withAppContext } from './appContext'
import { EXHIBITION_PAYMENT_CALLBACK } from './exhibitionPaths'

/** App route Paytm should redirect to instead of the raw MMTS JSON endpoint. */
export function buildPaymentCallbackPath(orderId, { journeyId, exhibition = false } = {}) {
  const params = new URLSearchParams()
  if (orderId) params.set('order_id', String(orderId))
  if (journeyId != null) params.set('id', String(journeyId))
  const base = exhibition ? EXHIBITION_PAYMENT_CALLBACK : '/payment/callback'
  return withAppContext(`${base}?${params.toString()}`)
}

export function buildPaymentCallbackUrl(orderId, options = {}) {
  if (typeof window === 'undefined') return buildPaymentCallbackPath(orderId, options)
  return `${window.location.origin}${buildPaymentCallbackPath(orderId, options)}`
}
