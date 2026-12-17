import { useCallback, useEffect, useRef } from 'react'
import { Navigate, useSearchParams } from 'react-router-dom'
import { useAtomValue, useSetAtom } from 'jotai'
import {
  confirmExhibitionBooking,
  fetchExhibitionPgStatus,
  isExhibitionOrderId,
} from '../api/exhibition'
import { acknowledgePgCallback, getOrderId } from '../api/orders'
import { PaymentRedirectScreen } from '../components/PaymentRedirectScreen'
import { useAppNavigate } from '../hooks/useAppNavigate'
import { useJourneyOptionById } from '../hooks/useJourneyOptions'
import { PG_STATUS_POLL_MS, usePgStatusPolling } from '../hooks/usePgStatusPolling'
import { withAppContext } from '../lib/appContext'
import {
  EXHIBITION_PAYMENT_FAILED,
  EXHIBITION_ROOT,
  exhibitionSuccessPath,
} from '../lib/exhibitionPaths'
import { buildSuccessPath } from '../lib/successUrl'
import { loadBusTicketByOrder } from '../features/busTicket/session'
import { orderAtom } from '../store/journey'
import '../components/PaymentRedirectScreen.css'

const PAYTM_MESSAGE_SOURCE = 'meeticket-paytm'

function notifyParent(eventName, data) {
  if (window.parent === window) return
  window.parent.postMessage({ source: PAYTM_MESSAGE_SOURCE, eventName, data }, window.location.origin)
}

/**
 * /payment/callback?order_id=ORD-…&id={journeyId}
 * Branded landing page after Paytm redirect — hides raw MMTS JSON response.
 */
export function PaymentCallbackPage() {
  const [params] = useSearchParams()
  const navigate = useAppNavigate()
  const storedOrder = useAtomValue(orderAtom)
  const setOrder = useSetAtom(orderAtom)

  const orderId = params.get('order_id') || params.get('orderId') || getOrderId(storedOrder)
  const journeyId = params.get('id') || storedOrder?.journeyId
  const journey = useJourneyOptionById(journeyId)
  const exhibitionFlow =
    storedOrder?.flow === 'exhibition' || isExhibitionOrderId(orderId)

  const navigatedRef = useRef(false)
  const notifiedRef = useRef(false)

  useEffect(() => {
    if (!orderId || notifiedRef.current) return
    notifiedRef.current = true
    notifyParent('CALLBACK_RECEIVED', { orderId })
  }, [orderId])

  useEffect(() => {
    if (!orderId) return undefined
    const controller = new AbortController()
    acknowledgePgCallback(orderId, { signal: controller.signal }).catch(() => {})
    return () => controller.abort()
  }, [orderId])

  const goToSuccess = useCallback(
    (pgStatus) => {
      if (navigatedRef.current) return
      navigatedRef.current = true

      const resolvedOrderId = getOrderId(storedOrder) ?? pgStatus?.order_id ?? orderId
      if (storedOrder?.flow === 'exhibition' || isExhibitionOrderId(resolvedOrderId)) {
        const bookingId = String(pgStatus?.booking_id || pgStatus?.bookingId || '').trim()
        confirmExhibitionBooking(resolvedOrderId, {
          bookingId: bookingId || resolvedOrderId,
          booking_id: bookingId || undefined,
          status: 'VALID',
        })
        navigate(exhibitionSuccessPath(resolvedOrderId), { replace: true })
        return
      }
      navigate(
        buildSuccessPath({
          orderId: resolvedOrderId,
          flow: loadBusTicketByOrder(resolvedOrderId) ? 'bus' : undefined,
        }),
        { replace: true },
      )
    },
    [navigate, orderId, storedOrder],
  )

  const goToFailed = useCallback(
    (pgStatus) => {
      if (navigatedRef.current) return
      navigatedRef.current = true
      setOrder({ ...storedOrder, pgStatus })
      const failedOrderId = getOrderId(storedOrder) ?? pgStatus?.order_id ?? orderId
      if (storedOrder?.flow === 'exhibition' || isExhibitionOrderId(failedOrderId)) {
        navigate(EXHIBITION_PAYMENT_FAILED, { replace: true })
        return
      }
      if (loadBusTicketByOrder(failedOrderId)) {
        navigate('/payment/failed?flow=bus', { replace: true })
        return
      }
      navigate(`/payment/failed?id=${journeyId ?? journey?.id ?? ''}`, { replace: true })
    },
    [journey?.id, journeyId, navigate, orderId, setOrder, storedOrder],
  )

  const onPgUpdate = useCallback(
    (pgStatus) => {
      setOrder((prev) => ({ ...prev, pgStatus }))
    },
    [setOrder],
  )

  usePgStatusPolling(orderId, {
    enabled: Boolean(orderId),
    intervalMs: PG_STATUS_POLL_MS,
    fetchStatus: exhibitionFlow ? fetchExhibitionPgStatus : undefined,
    onUpdate: onPgUpdate,
    onPaymentFailed: goToFailed,
    onPaymentSuccess: goToSuccess,
  })

  if (!orderId) {
    return (
      <Navigate
        to={withAppContext(exhibitionFlow ? EXHIBITION_ROOT : '/journey')}
        replace
      />
    )
  }

  return (
    <PaymentRedirectScreen
      title="Payment received"
      message="Please wait while we confirm your booking and redirect you to Mee Ticket."
      orderId={orderId}
    />
  )
}
