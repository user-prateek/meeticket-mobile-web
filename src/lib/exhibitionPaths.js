/** Exhibition feature lives entirely under `/exhibition/*` (payment included). */

export const EXHIBITION_ROOT = '/exhibition'
export const EXHIBITION_PAYMENT = '/exhibition/payment'
export const EXHIBITION_PAYMENT_CHECKOUT = '/exhibition/payment/checkout'
export const EXHIBITION_PAYMENT_CALLBACK = '/exhibition/payment/callback'
export const EXHIBITION_PAYMENT_FAILED = '/exhibition/payment/failed'
export const EXHIBITION_SUCCESS = '/exhibition/success'
export const EXHIBITION_TICKETS = '/exhibition/tickets'

export function isExhibitionPath(pathname = '') {
  const path = String(pathname || '')
  return path === EXHIBITION_ROOT || path.startsWith(`${EXHIBITION_ROOT}/`)
}

export function isExhibitionPaymentPath(pathname = '') {
  const path = String(pathname || '')
  return path === EXHIBITION_PAYMENT || path.startsWith(`${EXHIBITION_PAYMENT}/`)
}

export function exhibitionSuccessPath(orderId) {
  const id = String(orderId || '').trim()
  return id
    ? `${EXHIBITION_SUCCESS}?order=${encodeURIComponent(id)}`
    : EXHIBITION_SUCCESS
}
