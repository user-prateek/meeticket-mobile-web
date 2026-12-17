import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, useLocation, useSearchParams } from 'react-router-dom'
import { useAtomValue, useSetAtom } from 'jotai'
import { Header } from '../components/Header'
import { PaymentRedirectScreen } from '../components/PaymentRedirectScreen'
import {
  confirmExhibitionBooking,
  fetchExhibitionPgStatus,
  isExhibitionOrderId,
} from '../api/exhibition'
import { getOrderId, getPaytmPgData, isPgPaymentFailed } from '../api/orders'
import { useAppNavigate } from '../hooks/useAppNavigate'
import { useJourneyOptionById } from '../hooks/useJourneyOptions'
import { PG_STATUS_POLL_MS, usePgStatusPolling } from '../hooks/usePgStatusPolling'
import { buildPaymentCallbackUrl } from '../lib/paymentCallback'
import { buildSuccessPath } from '../lib/successUrl'
import { withAppContext } from '../lib/appContext'
import {
  EXHIBITION_PAYMENT_CHECKOUT,
  EXHIBITION_PAYMENT_FAILED,
  EXHIBITION_ROOT,
  exhibitionSuccessPath,
  isExhibitionPaymentPath,
} from '../lib/exhibitionPaths'
import {
  isPaytmParentMessage,
  PAYTM_CLOSED_EVENTS,
  PAYTM_FAILURE_EVENTS,
  PAYTM_SUCCESS_EVENTS,
} from '../lib/paytmCheckout'
import { cabDirectPath, isCabDirectRequest, rideHomePath } from '../lib/cabDirect'
import { tripToSearch } from '../lib/tripQuery'
import { lastMileSelectionAtom, orderAtom, tripAtom } from '../store/journey'
import '../components/PaymentRedirectScreen.css'
import './PaymentPage.css'

/**
 * /payment?id=1
 * Paytm checkout + poll until payment succeeds or fails.
 * Leg booking continues on /success while ispolling is true.
 */
export function PaymentPage() {
  const [params] = useSearchParams()
  const location = useLocation()
  const navigate = useAppNavigate()
  const trip = useAtomValue(tripAtom)
  const storedOrder = useAtomValue(orderAtom)
  const lastMile = useAtomValue(lastMileSelectionAtom)
  const setOrder = useSetAtom(orderAtom)

  const journeyId = params.get('id')
  const journey = useJourneyOptionById(journeyId)
  const cabDirect = isCabDirectRequest(params, lastMile, journey)
  const busFlow = params.get('flow') === 'bus'
  const livebusFlow = params.get('flow') === 'livebus'

  const orderId = getOrderId(storedOrder)
  const exhibitionFlow =
    isExhibitionPaymentPath(location.pathname) ||
    params.get('flow') === 'exhibition' ||
    storedOrder?.flow === 'exhibition' ||
    isExhibitionOrderId(orderId)
  const pg = useMemo(() => getPaytmPgData(storedOrder?.pgInitiate), [storedOrder?.pgInitiate])
  const checkoutSrc = useMemo(
    () =>
      withAppContext(exhibitionFlow ? EXHIBITION_PAYMENT_CHECKOUT : '/payment/checkout'),
    [exhibitionFlow],
  )

  const [error, setError] = useState('')
  const [pollingActive, setPollingActive] = useState(true)
  const [processingPayment, setProcessingPayment] = useState(false)
  const navigatedRef = useRef(false)
  const iframeLoadsRef = useRef(0)

  useEffect(() => {
    if (!orderId || !import.meta.env.DEV) return
    console.info(
      '[payment] Preferred Paytm callback URL:',
      buildPaymentCallbackUrl(orderId, { journeyId: journey?.id, exhibition: exhibitionFlow }),
    )
  }, [exhibitionFlow, journey?.id, orderId])

  const beginProcessing = useCallback(() => {
    setProcessingPayment(true)
    setPollingActive(true)
  }, [])

  const goToSuccess = useCallback(
    (pgStatus) => {
      if (navigatedRef.current) return
      navigatedRef.current = true
      setPollingActive(false)

      const resolvedOrderId = getOrderId(storedOrder) ?? pgStatus?.order_id
      if (exhibitionFlow) {
        const bookingId = String(pgStatus?.booking_id || pgStatus?.bookingId || '').trim()
        confirmExhibitionBooking(resolvedOrderId, {
          bookingId: bookingId || resolvedOrderId,
          booking_id: bookingId || undefined,
          status: 'VALID',
        })
        navigate(exhibitionSuccessPath(resolvedOrderId), { replace: true })
        return
      }
      if (livebusFlow) {
        // Livebus success UI — same pg/status API as journey, different page.
        navigate(`/livebus/ticket?order=${encodeURIComponent(resolvedOrderId || '')}`, {
          replace: true,
        })
        return
      }
      navigate(
        buildSuccessPath({
          orderId: resolvedOrderId,
          flow: busFlow ? 'bus' : undefined,
        }),
        { replace: true },
      )
    },
    [busFlow, exhibitionFlow, livebusFlow, navigate, storedOrder],
  )

  const goToFailed = useCallback(
    (pgStatus) => {
      if (navigatedRef.current) return
      navigatedRef.current = true
      setPollingActive(false)
      setOrder({ ...storedOrder, pgStatus })
      if (exhibitionFlow) {
        navigate(EXHIBITION_PAYMENT_FAILED, { replace: true })
        return
      }
      if (livebusFlow) {
        navigate('/payment/failed?flow=livebus', { replace: true })
        return
      }
      if (busFlow) {
        navigate('/payment/failed?flow=bus', { replace: true })
        return
      }
      const failed = new URLSearchParams({ id: String(journey?.id ?? journeyId ?? '') })
      if (cabDirect) failed.set('direct', '1')
      navigate(`/payment/failed?${failed.toString()}`, { replace: true })
    },
    [
      busFlow,
      cabDirect,
      exhibitionFlow,
      journey?.id,
      journeyId,
      livebusFlow,
      navigate,
      setOrder,
      storedOrder,
    ],
  )

  const onPgUpdate = useCallback(
    (pgStatus) => {
      if (isPgPaymentFailed(pgStatus)) return
      setOrder((prev) => ({ ...prev, pgStatus }))
    },
    [setOrder],
  )

  usePgStatusPolling(orderId, {
    enabled: Boolean(orderId) && pollingActive,
    intervalMs: processingPayment ? 2000 : PG_STATUS_POLL_MS,
    fetchStatus: exhibitionFlow ? fetchExhibitionPgStatus : undefined,
    onUpdate: onPgUpdate,
    onPaymentFailed: goToFailed,
    onPaymentSuccess: goToSuccess,
  })

  useEffect(() => {
    function onPaytmMessage(event) {
      if (!isPaytmParentMessage(event) || !orderId || navigatedRef.current) return

      const { eventName } = event.data
      if (PAYTM_SUCCESS_EVENTS.has(eventName) || PAYTM_FAILURE_EVENTS.has(eventName)) {
        beginProcessing()
        return
      }
      if (PAYTM_CLOSED_EVENTS.has(eventName)) {
        setError('Payment window closed before completion.')
      }
    }

    window.addEventListener('message', onPaytmMessage)
    return () => window.removeEventListener('message', onPaytmMessage)
  }, [beginProcessing, orderId])

  function onCheckoutFrameLoad() {
    iframeLoadsRef.current += 1
    if (iframeLoadsRef.current > 1) {
      beginProcessing()
    }
  }

  if (!journey && !busFlow && !livebusFlow && !exhibitionFlow) {
    const fallback = cabDirect
      ? rideHomePath(trip)
      : trip
        ? `/journey${tripToSearch(trip)}`
        : '/journey'
    return <Navigate to={withAppContext(fallback)} replace />
  }

  if (!storedOrder?.pgInitiate || !pg.checkoutJsUrl) {
    if (exhibitionFlow) {
      return <Navigate to={withAppContext(EXHIBITION_ROOT)} replace />
    }
    if (livebusFlow) {
      return <Navigate to={withAppContext('/livebus')} replace />
    }
    if (busFlow) {
      return <Navigate to={withAppContext('/bus/summary')} replace />
    }
    if (storedOrder?.payAtPickupOnly) {
      const paidOrderId = getOrderId(storedOrder)
      return (
        <Navigate
          to={withAppContext(buildSuccessPath({ orderId: paidOrderId }))}
          replace
        />
      )
    }
    const fallback = cabDirect
      ? cabDirectPath({
          trip,
          providerId: lastMile?.providerId,
          modeId: lastMile?.modeId,
          vehicleId: lastMile?.vehicleId,
        })
      : `/journey-detail?id=${journey.id}`
    return <Navigate to={withAppContext(fallback)} replace />
  }

  function backToDetail() {
    if (exhibitionFlow) {
      navigate(EXHIBITION_ROOT)
      return
    }
    if (livebusFlow) {
      navigate('/livebus')
      return
    }
    if (busFlow) {
      navigate('/bus/summary')
      return
    }
    if (cabDirect) {
      navigate(
        cabDirectPath({
          trip,
          providerId: lastMile?.providerId,
          modeId: lastMile?.modeId,
          vehicleId: lastMile?.vehicleId,
        }),
      )
      return
    }
    const next = new URLSearchParams({ id: String(journey.id) })
    if (lastMile?.providerId) next.set('provider', lastMile.providerId)
    if (lastMile?.modeId) next.set('mode', lastMile.modeId)
    if (lastMile?.vehicleId) next.set('vehicle', lastMile.vehicleId)
    navigate(`/journey-detail?${next.toString()}`)
  }

  return (
    <section className="mt-payment-page">
      <Header title="Complete Payment" onBack={backToDetail} />

      <div className="mt-payment-page__summary">
        <p>
          Order <strong>{orderId}</strong>
        </p>
        <p>
          Amount <strong>₹{pg.amount}</strong>
        </p>
        <p className="mt-payment-page__hint">Complete payment in Paytm below.</p>
        {error ? <p className="mt-payment-page__error">{error}</p> : null}
      </div>

      <div className={`mt-payment-page__frame-wrap${processingPayment ? ' is-processing' : ''}`}>
        {processingPayment ? (
          <div className="mt-payment-page__processing">
            <PaymentRedirectScreen
              compact
              title="Payment received"
              message="Confirming your payment and redirecting to Mee Ticket…"
              orderId={orderId}
            />
          </div>
        ) : null}
        <iframe
          className="mt-payment-page__frame"
          title="Paytm checkout"
          src={checkoutSrc}
          allow="payment *"
          onLoad={onCheckoutFrameLoad}
        />
      </div>
    </section>
  )
}
