import { useCallback, useEffect, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAppNavigate } from '../hooks/useAppNavigate'
import { withAppContext } from './appContext'
import { rideHomePath } from './cabDirect'
import { tripToSearch } from './tripQuery'

/** Internal app path only — blocks open redirects. */
export function sanitizeReturnTo(value) {
  if (!value || typeof value !== 'string') return null
  const path = value.trim()
  if (!path.startsWith('/') || path.startsWith('//')) return null
  return path
}

/**
 * Build /success?order=ORD-…
 * `flow=bus` is the instant onboard-bus success page: one TGSRTC ticket, no mode tabs.
 */
export function buildSuccessPath({ orderId, returnTo, fromCheckout, flow } = {}) {
  const params = new URLSearchParams()
  if (orderId) params.set('order', String(orderId))
  if (flow) params.set('flow', String(flow))
  // After PG, success is order-id only — tickets/Map Guide come from pg/status.
  // returnTo is still allowed for in-app opens (e.g. bookings list).
  const safeReturn = sanitizeReturnTo(returnTo)
  if (safeReturn) params.set('returnTo', safeReturn)
  if (fromCheckout) params.set('from', 'checkout')
  const query = params.toString()
  return withAppContext(query ? `/success?${query}` : '/success')
}

export function journeyReturnPath(trip) {
  return trip ? `/journey${tripToSearch(trip)}` : '/journey'
}

export function featureHomePath(trip, { cabDirect = false } = {}) {
  return cabDirect ? rideHomePath(trip) : journeyReturnPath(trip)
}

/** Where Success should send the user on back (title bar or browser). */
export function resolveSuccessReturnTo(searchParams, trip, { cabDirect = false } = {}) {
  const explicit = sanitizeReturnTo(searchParams.get('returnTo'))
  if (explicit) return withAppContext(explicit)

  if (searchParams.get('from') === 'checkout') {
    return withAppContext(featureHomePath(trip, { cabDirect }))
  }

  return null
}

/**
 * Success page back: honor returnTo / checkout → same feature home; else history.back().
 * Cab-direct stays on /ride; journey stays on /journey — never cross.
 */
export function useSuccessBackNavigation(trip, { cabDirect = false } = {}) {
  const [params] = useSearchParams()
  const navigate = useAppNavigate()

  const returnPath = useMemo(
    () => resolveSuccessReturnTo(params, trip, { cabDirect }),
    [params, trip, cabDirect],
  )
  const fromCheckout = params.get('from') === 'checkout'

  const goBack = useCallback(() => {
    if (fromCheckout && returnPath) {
      navigate(returnPath, { replace: true })
      return
    }
    if (returnPath) {
      if (window.history.length > 1) {
        navigate(-1)
        return
      }
      navigate(returnPath, { replace: true })
      return
    }
    if (window.history.length > 1) {
      navigate(-1)
      return
    }
    navigate(withAppContext(featureHomePath(trip, { cabDirect })), { replace: true })
  }, [cabDirect, fromCheckout, navigate, returnPath, trip])

  useEffect(() => {
    if (!fromCheckout || !returnPath) return undefined

    const onPopState = () => {
      navigate(returnPath, { replace: true })
    }

    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [fromCheckout, navigate, returnPath])

  return goBack
}
