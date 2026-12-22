import { useEffect, useRef, useState } from 'react'
import meeticketLogo from '../../assets/brands/meeticket.png'
import {
  clearPendingWalkerPassPayment,
  pollWalkerPassOrderStatus,
  readPendingWalkerPassPayment,
  rememberWalkerApplyResult,
} from '../../api/walkerPass'
import { BackIcon } from '../../components/icons'
import { useAppNavigate } from '../../hooks/useAppNavigate'
import {
  closePaytmCheckout,
  invokePaytmCheckout,
  PAYTM_CHECKOUT_HOST_ID,
  PAYTM_CLOSED_EVENTS,
  PAYTM_FAILURE_EVENTS,
  PAYTM_SUCCESS_EVENTS,
} from '../../lib/paytmCheckout'
import '../busPass/PassPaymentPage.css'

export function WalkerPassPaymentPage() {
  const navigate = useAppNavigate()
  const pendingRef = useRef(readPendingWalkerPassPayment())
  const finishingRef = useRef(false)
  const [phase, setPhase] = useState('opening')
  const [error, setError] = useState('')
  const [statusHint, setStatusHint] = useState('')

  const pending = pendingRef.current
  const orderId = String(pending?.orderId || '').trim()

  useEffect(() => {
    if (!pending?.orderId || !pending?.txnToken || !pending?.checkoutJsUrl) {
      setPhase('error')
      setError('Payment session missing. Go back and try again.')
      return undefined
    }

    let cancelled = false
    const controller = new AbortController()

    async function verifyPayment(eventName) {
      if (finishingRef.current || cancelled) return
      finishingRef.current = true

      if (PAYTM_CLOSED_EVENTS.has(eventName)) {
        setPhase('failed')
        setError('Payment was cancelled. You can try again.')
        finishingRef.current = false
        return
      }

      setPhase('verifying')
      setError('')
      setStatusHint('Verifying payment…')

      try {
        const status = await pollWalkerPassOrderStatus(pending.orderId, {
          signal: controller.signal,
        })
        if (cancelled) return

        if (!status?.isSuccess) {
          setPhase('failed')
          setError(
            status?.isPending
              ? 'Payment is still pending. Check again in a few minutes.'
              : status?.resultMsg || 'Payment failed. You can start a new payment.',
          )
          finishingRef.current = false
          return
        }

        const passUserId = status.passUserDetailsId || pending.passUserId
        rememberWalkerApplyResult({
          ...pending,
          passUserId,
          txnId: status.txnId,
          txnToken: undefined,
        })
        clearPendingWalkerPassPayment()

        const qs = new URLSearchParams({
          order: pending.orderId,
          parkId: String(pending.parkId || ''),
        })
        if (pending.passId) qs.set('type', String(pending.passId))
        if (passUserId) qs.set('passUserId', String(passUserId))
        navigate(`/walker-pass/success?${qs.toString()}`, { replace: true })
      } catch (err) {
        if (err?.name === 'AbortError') return
        setPhase('failed')
        setError(err?.message || 'Could not verify payment')
        finishingRef.current = false
      }
    }

    async function openCheckout() {
      try {
        setPhase('opening')
        setError('')
        await invokePaytmCheckout({
          orderId: pending.orderId,
          txnToken: pending.txnToken,
          amount: pending.paytmAmount || pending.amount,
          checkoutJsUrl: pending.checkoutJsUrl,
          tokenType: pending.tokenType || 'TXN_TOKEN',
          onMerchant(eventName) {
            if (
              PAYTM_SUCCESS_EVENTS.has(eventName) ||
              PAYTM_FAILURE_EVENTS.has(eventName) ||
              PAYTM_CLOSED_EVENTS.has(eventName)
            ) {
              verifyPayment(eventName)
            }
          },
        })
        if (!cancelled && !finishingRef.current) {
          setPhase('waiting')
          setStatusHint('Complete payment below.')
        }
      } catch (err) {
        if (cancelled) return
        setPhase('error')
        setError(err?.message || 'Could not open Paytm checkout')
      }
    }

    openCheckout()
    return () => {
      cancelled = true
      controller.abort()
      closePaytmCheckout()
    }
    // pending session is fixed for this mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigate])

  function goBack() {
    clearPendingWalkerPassPayment()
    const qs = new URLSearchParams()
    if (pending?.passId) qs.set('type', String(pending.passId))
    if (pending?.parkId) qs.set('parkId', String(pending.parkId))
    navigate(pending?.passId ? `/walker-pass/apply?${qs.toString()}` : '/walker-pass')
  }

  return (
    <div className="bp-pay">
      <header className="bp-pay__header">
        <button type="button" className="bp-pay__back" onClick={goBack} aria-label="Go back">
          <BackIcon size={22} />
        </button>
        <h1 className="bp-pay__title">Pay for Walker&apos;s Pass</h1>
        <img className="bp-pay__logo" src={meeticketLogo} alt="MeeTicket" />
      </header>

      <div className="bp-pay__body">
        {orderId ? <p className="bp-pay__order">Order: {orderId}</p> : null}
        {pending?.passName ? <p className="bp-pay__pass">{pending.passName}</p> : null}
        {pending?.amount ? <p className="bp-pay__amount">₹{String(pending.amount)}</p> : null}

        {phase === 'opening' ? (
          <p className="bp-pay__status" role="status">
            Opening Paytm…
          </p>
        ) : null}
        {phase === 'waiting' || phase === 'verifying' ? (
          <p className="bp-pay__status" role="status">
            {statusHint || 'Processing…'}
          </p>
        ) : null}
        {phase === 'opening' || phase === 'waiting' || phase === 'verifying' ? (
          <div
            id={PAYTM_CHECKOUT_HOST_ID}
            className="bp-pay__checkout"
            aria-label="Paytm checkout"
          />
        ) : null}
        {phase === 'error' || phase === 'failed' ? (
          <div className="bp-pay__error" role="alert">
            <p>{error}</p>
            <button type="button" className="bp-pay__retry" onClick={goBack}>
              Back to apply
            </button>
          </div>
        ) : null}
      </div>
    </div>
  )
}
