import { useEffect, useRef, useState } from 'react'
import { getRecentExhibitionMobiles, rememberExhibitionMobile } from '../../api/exhibition'

const INDIAN_MOBILE_RE = /^[6-9]\d{9}$/

/**
 * Popup shown when the user taps "View ticket" without a valid mobile number in state.
 * Displays up to 2 previously used mobile numbers from localStorage as quick-tap suggestions.
 */
export function ExhibitionViewTicketModal({ onSubmit, onClose }) {
  const [mobile, setMobile] = useState('')
  const [error, setError] = useState('')
  const [suggestions] = useState(() => getRecentExhibitionMobiles(2))
  const inputRef = useRef(null)

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  useEffect(() => {
    function onKey(event) {
      if (event.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  function pickSuggestion(num) {
    setMobile(num)
    setError('')
    rememberExhibitionMobile(num)
    onSubmit?.(num)
  }

  function submit(event) {
    event?.preventDefault()
    if (!INDIAN_MOBILE_RE.test(mobile)) {
      setError('Enter a valid 10-digit Indian mobile number starting with 6–9.')
      return
    }
    rememberExhibitionMobile(mobile)
    onSubmit?.(mobile)
  }

  return (
    <div className="ex-otp" role="presentation">
      <button
        type="button"
        className="ex-otp__backdrop"
        aria-label="Close"
        onClick={onClose}
      />
      <form
        className="ex-otp__sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ex-vt-title"
        onSubmit={submit}
      >
        <div className="ex-otp__head">
          <h2 id="ex-vt-title" className="ex-otp__title">
            View Your Tickets
          </h2>
          <button
            type="button"
            className="ex-otp__close"
            aria-label="Close"
            onClick={onClose}
          >
            <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
              <path
                d="M4 4l10 10M14 4 4 14"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>

        <p className="ex-otp__dest">
          Enter the 10-digit mobile number used to book your exhibition tickets.
        </p>

        {suggestions.length > 0 ? (
          <div className="ex-vt__suggestions" aria-label="Previously used numbers">
            <span className="ex-vt__suggestions-label">Recent numbers</span>
            <div className="ex-vt__chips">
              {suggestions.map((num) => (
                <button
                  key={num}
                  type="button"
                  className="ex-vt__chip"
                  onClick={() => pickSuggestion(num)}
                >
                  +91 {num}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        <label className="ex-otp__field">
          <span className="ex-otp__label">Mobile Number</span>
          <input
            ref={inputRef}
            value={mobile}
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            maxLength={10}
            placeholder="10-digit mobile"
            aria-invalid={error ? true : undefined}
            onChange={(event) => {
              const raw = event.target.value.replace(/\D/g, '').slice(0, 10)
              setMobile(raw)
              if (error) setError('')
            }}
          />
        </label>

        {error ? (
          <p className="ex-otp__error" role="alert">
            {error}
          </p>
        ) : null}

        <button
          type="submit"
          className="ex-otp__cta"
          disabled={!INDIAN_MOBILE_RE.test(mobile)}
        >
          View Tickets
        </button>
      </form>
    </div>
  )
}
