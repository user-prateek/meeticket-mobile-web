import { useEffect, useRef, useState } from 'react'
import { EXHIBITION_OTP_LENGTH } from '../../api/exhibitionOtp'

function secondsUntil(ts) {
  return Math.max(0, Math.ceil((ts - Date.now()) / 1000))
}

/**
 * OTP entry for the number in `targetMobile` (the number the OTP was requested for).
 * `currentMobile` is the live form value — only used to warn when it no longer matches.
 * Mount only while open (keyed per number) so OTP input state starts fresh.
 */
export function ExhibitionOtpModal({
  targetMobile,
  currentMobile,
  sendState,
  sendError,
  otpUsable = true,
  resendAt,
  onResend,
  onVerify,
  onClose,
}) {
  const [otp, setOtp] = useState('')
  const [verifying, setVerifying] = useState(false)
  const [error, setError] = useState('')
  const [, setTick] = useState(0)
  const inputRef = useRef(null)
  const resendIn = secondsUntil(resendAt)

  useEffect(() => {
    if (!resendAt) return undefined
    const id = window.setInterval(() => setTick((n) => n + 1), 1000)
    return () => window.clearInterval(id)
  }, [resendAt])

  useEffect(() => {
    if (sendState === 'sent') inputRef.current?.focus()
  }, [sendState])

  useEffect(() => {
    function onKey(event) {
      if (event.key === 'Escape' && !verifying) onClose?.()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [verifying, onClose])

  const sending = sendState === 'sending'
  const sent = sendState === 'sent'
  const canSubmit = sent && otpUsable && otp.length === EXHIBITION_OTP_LENGTH && !verifying
  const numberChanged = Boolean(currentMobile) && currentMobile !== targetMobile

  async function submit(event) {
    event?.preventDefault()
    if (!canSubmit) return
    setVerifying(true)
    setError('')
    try {
      await onVerify(otp)
    } catch (err) {
      setError(err?.message || 'Could not verify OTP. Please try again.')
      setVerifying(false)
    }
  }

  function resend() {
    if (sending || verifying || resendIn > 0) return
    setOtp('')
    setError('')
    onResend?.()
  }

  return (
    <div className="ex-otp" role="presentation">
      <button
        type="button"
        className="ex-otp__backdrop"
        aria-label="Close OTP verification"
        disabled={verifying}
        onClick={onClose}
      />
      <form
        className="ex-otp__sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ex-otp-title"
        onSubmit={submit}
      >
        <div className="ex-otp__head">
          <h2 id="ex-otp-title" className="ex-otp__title">
            Verify Mobile Number
          </h2>
          <button
            type="button"
            className="ex-otp__close"
            aria-label="Close"
            disabled={verifying}
            onClick={onClose}
          >
            <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
              <path d="M4 4l10 10M14 4 4 14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        <p className="ex-otp__dest" role="status">
          {sending ? (
            <>
              Sending OTP to <strong>+91 {targetMobile}</strong>…
            </>
          ) : sent ? (
            <>
              OTP has been sent to <strong>+91 {targetMobile}</strong>
            </>
          ) : (
            <>
              Could not send OTP to <strong>+91 {targetMobile}</strong>
            </>
          )}
        </p>

        {numberChanged ? (
          <p className="ex-otp__notice">
            The number on the form has changed. This OTP can only verify +91 {targetMobile}.
          </p>
        ) : null}

        {sent ? (
          <label className="ex-otp__field">
            <span className="ex-otp__label">Enter {EXHIBITION_OTP_LENGTH}-digit OTP</span>
            <input
              ref={inputRef}
              value={otp}
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]*"
              maxLength={EXHIBITION_OTP_LENGTH}
              placeholder={'•'.repeat(EXHIBITION_OTP_LENGTH)}
              disabled={verifying || !otpUsable}
              aria-invalid={error ? true : undefined}
              onChange={(event) => {
                setOtp(event.target.value.replace(/\D/g, '').slice(0, EXHIBITION_OTP_LENGTH))
                if (error) setError('')
              }}
            />
          </label>
        ) : null}

        {error || (sendState === 'error' && sendError) ? (
          <p className="ex-otp__error" role="alert">
            {error || sendError}
          </p>
        ) : null}

        <button type="submit" className="ex-otp__cta" disabled={!canSubmit}>
          {verifying ? (
            <>
              <span className="ex-otp__spinner" aria-hidden="true" />
              Verifying…
            </>
          ) : (
            'Verify OTP'
          )}
        </button>

        <p className="ex-otp__resend">
          Didn&apos;t get the OTP?{' '}
          {sending ? (
            <span className="ex-otp__resend-wait">Sending…</span>
          ) : resendIn > 0 ? (
            <span className="ex-otp__resend-wait">Resend in {resendIn}s</span>
          ) : (
            <button
              type="button"
              className="ex-otp__resend-btn"
              disabled={verifying}
              onClick={resend}
            >
              {sendState === 'error' ? 'Try again' : otpUsable ? 'Resend OTP' : 'Get a new OTP'}
            </button>
          )}
        </p>
      </form>
    </div>
  )
}
