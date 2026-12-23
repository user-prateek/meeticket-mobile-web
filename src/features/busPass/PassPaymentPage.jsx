import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import meeticketLogo from '../../assets/brands/meeticket.png'
import {
  clearPendingBusPassPayment,
  insertGeneralPassData,
  initiateBusPassRenewal,
  pickPassIdFromIssueResponse,
  readPendingBusPassPayment,
  rememberIssuedBusPass,
  saveCardPaymentTransactionsWeb,
} from '../../api/busPass'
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
import './PassPaymentPage.css'

function resultFromPaytmEvent(eventName, data, orderId) {
  const payload = data && typeof data === 'object' ? data : {}
  const status = PAYTM_SUCCESS_EVENTS.has(eventName)
    ? 'TXN_SUCCESS'
    : PAYTM_FAILURE_EVENTS.has(eventName)
      ? 'TXN_FAILURE'
      : PAYTM_CLOSED_EVENTS.has(eventName)
        ? 'TXN_FAILURE'
        : String(payload.STATUS || payload.status || eventName || '').toUpperCase()

  return {
    STATUS: status,
    ORDERID: String(payload.ORDERID || payload.orderId || orderId || ''),
    TXNAMOUNT: String(payload.TXNAMOUNT || payload.txnAmount || payload.amount || ''),
    TXNID: payload.TXNID || payload.txnId || null,
    PAYMENTMODE: payload.PAYMENTMODE || payload.paymentMode || 'UPI',
    RESPCODE: String(payload.RESPCODE || payload.resultCode || ''),
    RESPMSG: String(payload.RESPMSG || payload.resultMsg || eventName || ''),
    eventName,
  }
}

export function PassPaymentPage() {
  const navigate = useAppNavigate()
  const [params] = useSearchParams()
  const typeFromUrl = String(params.get('type') || '').trim()

  const pendingRef = useRef(readPendingBusPassPayment())
  const finishingRef = useRef(false)
  const [phase, setPhase] = useState('opening')
  const [error, setError] = useState('')
  const [statusHint, setStatusHint] = useState('')

  const pending = pendingRef.current
  const passTypeId = String(pending?.passTypeId || typeFromUrl || '').trim()
  const orderId = String(pending?.orderId || '').trim()

  useEffect(() => {
    if (!pending?.orderId || !pending?.txnToken || !pending?.checkoutJsUrl) {
      setPhase('error')
      setError('Payment session missing. Go back and try again.')
      return undefined
    }

    let cancelled = false
    const controller = new AbortController()

    async function finishAfterIframe(eventName, data) {
      if (finishingRef.current || cancelled) return
      finishingRef.current = true
      setPhase('saving')
      setError('')
      setStatusHint('Saving payment response…')

      // Trust Paytm iframe / onMerchant callback — no OrderStatusCallWeb poll.
      const responseJson = resultFromPaytmEvent(eventName, data, pending.orderId)
      const resultStatus = String(responseJson.STATUS || '').toUpperCase()

      try {
        await saveCardPaymentTransactionsWeb({
          orderId: pending.orderId,
          responseJson,
          userId: pending.userId,
        })
      } catch (err) {
        console.warn('[bus-pass] SaveCardPaymentTransactionsWeb failed', err)
      }

      if (cancelled) return

      if (resultStatus === 'TXN_FAILURE' || PAYTM_CLOSED_EVENTS.has(eventName)) {
        setPhase('failed')
        setError(responseJson.RESPMSG || 'Payment failed. You can start a new payment.')
        finishingRef.current = false
        return
      }

      if (resultStatus !== 'TXN_SUCCESS') {
        setPhase('failed')
        setError(responseJson.RESPMSG || `Unexpected payment status: ${resultStatus || eventName}`)
        finishingRef.current = false
        return
      }

      setPhase('issuing')
      setStatusHint('Issuing your bus pass…')

      try {
        let issueRaw = null
        if (pending.isRenewal) {
          issueRaw = await initiateBusPassRenewal(
            {
              ...(pending.renewal || {}),
              OrderId: pending.orderId,
              UserId: pending.userId,
              PassTypeId: pending.passTypeId,
            },
            { signal: controller.signal },
          )
        } else {
          issueRaw = await insertGeneralPassData(
            {
              form: pending.form,
              passTypeId: pending.passTypeId,
              orderId: pending.orderId,
              profileImgUrl: pending.profileImgUrl,
            },
            { signal: controller.signal },
          )
        }

        const passId = pickPassIdFromIssueResponse(issueRaw)
        rememberIssuedBusPass({
          orderId: pending.orderId,
          passId,
          passTypeId: pending.passTypeId,
          passTypeName: pending.passTypeName,
          amount: pending.amount,
          form: pending.form,
          profileImgUrl: pending.profileImgUrl,
          txnId: responseJson.TXNID,
          issueRaw,
        })
        clearPendingBusPassPayment()

        if (cancelled) return
        navigate(
          `/bus-pass/success?order=${encodeURIComponent(pending.orderId)}`,
          { replace: true },
        )
      } catch (err) {
        if (err?.name === 'AbortError') return
        setPhase('failed')
        setError(err?.message || 'Could not issue bus pass after payment')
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
          amount: pending.amount || pending.txnAmount,
          checkoutJsUrl: pending.checkoutJsUrl,
          tokenType: pending.tokenType || 'TXN_TOKEN',
          onMerchant(eventName, data) {
            if (
              PAYTM_SUCCESS_EVENTS.has(eventName) ||
              PAYTM_FAILURE_EVENTS.has(eventName) ||
              PAYTM_CLOSED_EVENTS.has(eventName)
            ) {
              finishAfterIframe(eventName, data)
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
    clearPendingBusPassPayment()
    if (passTypeId) {
      navigate(`/bus-pass/summary?type=${encodeURIComponent(passTypeId)}`)
      return
    }
    navigate('/bus-pass')
  }

  return (
    <div className="bp-pay">
      <header className="bp-pay__header">
        <button type="button" className="bp-pay__back" onClick={goBack} aria-label="Go back">
          <BackIcon size={22} />
        </button>
        <h1 className="bp-pay__title">Pay for Bus Pass</h1>
        <img className="bp-pay__logo" src={meeticketLogo} alt="MeeTicket" />
      </header>

      <div className="bp-pay__body">
        {orderId ? <p className="bp-pay__order">Order: {orderId}</p> : null}
        {pending?.passTypeName ? (
          <p className="bp-pay__pass">{pending.passTypeName}</p>
        ) : null}
        {pending?.amount ? (
          <p className="bp-pay__amount">₹{String(pending.amount)}</p>
        ) : null}

        {phase === 'opening' ? (
          <p className="bp-pay__status" role="status">
            Opening Paytm…
          </p>
        ) : null}
        {phase === 'waiting' || phase === 'saving' || phase === 'issuing' ? (
          <p className="bp-pay__status" role="status">
            {statusHint || 'Processing…'}
          </p>
        ) : null}
        {phase === 'opening' || phase === 'waiting' ? (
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
