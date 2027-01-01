import { useCallback, useEffect, useRef, useState } from 'react'
import { useSetAtom } from 'jotai'
import {
  EXHIBITION,
  EXHIBITION_MAX_TICKETS,
  createExhibitionOrderAndInitiatePg,
  exhibitionTotals,
  fetchExhibitionConfig,
  formatInr,
  rememberExhibitionMobile,
  resolveExhibitionMapOrigin,
  ticketsLabel,
} from '../../api/exhibition'
import { exhibitionRequireOtp } from '../../api/config'
import {
  EXHIBITION_OTP_RESEND_SECONDS,
  sendExhibitionOtp,
  verifyExhibitionOtp,
} from '../../api/exhibitionOtp'
import { useAppNavigate } from '../../hooks/useAppNavigate'
import { useAppSession } from '../../hooks/useAppSession'
import { GOTO_HOME_PATH } from '../../lib/appContext'
import {
  EXHIBITION_PAYMENT,
  EXHIBITION_TICKETS,
  exhibitionSuccessPath,
  isExhibitionWebViewHome,
} from '../../lib/exhibitionPaths'
import meeTicketLogo from '../../assets/brands/meeticket.png'
import { getEntryUserId, resolveEntryUserId } from '../../lib/userContext'
import { ExhibitionOtpModal } from './ExhibitionOtpModal'
import { ExhibitionViewTicketModal } from './ExhibitionViewTicketModal'
import { orderAtom } from '../../store/journey'
import {
  ArrowBackIcon,
  ClockIcon,
  PhoneIcon,
  PinIcon,
  ShieldIcon,
  TicketIcon,
} from './icons'
import './ExhibitionPage.css'

const NOTE_ICONS = [ClockIcon, TicketIcon, ShieldIcon]

function Stepper({ label, icon, hint, value, onChange, canInc }) {
  return (
    <div className="ex-step">
      <span className="ex-step__icon">{icon}</span>
      <div className="ex-step__copy">
        <p className="ex-step__label">{label}</p>
        <p className="ex-step__hint">{hint}</p>
      </div>
      <div className="ex-step__ctrl">
        <button
          type="button"
          className="ex-step__btn ex-step__btn--minus"
          aria-label={`Decrease ${label}`}
          disabled={value <= 0}
          onClick={() => onChange(value - 1)}
        >
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
            <path d="M3 7h8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </button>
        <span className="ex-step__count" aria-live="polite">
          {value}
        </span>
        <button
          type="button"
          className="ex-step__btn ex-step__btn--plus"
          aria-label={`Increase ${label}`}
          disabled={!canInc}
          onClick={() => onChange(value + 1)}
        >
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
            <path d="M3 7h8M7 3v8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </button>
      </div>
    </div>
  )
}

function digits10(value) {
  return String(value || '')
    .replace(/\D/g, '')
    .slice(-10)
}

const INDIAN_MOBILE_RE = /^[6-9]\d{9}$/

function isValidIndianMobile(value) {
  return INDIAN_MOBILE_RE.test(String(value || ''))
}

const INVALID_MOBILE_MESSAGE =
  'Enter a valid 10-digit mobile number starting with 6, 7, 8 or 9.'
const CHANGED_MOBILE_MESSAGE =
  'Your mobile number has changed. Please verify the new number using OTP before proceeding.'
const VERIFY_REQUIRED_MESSAGE = 'Please verify your mobile number using OTP before booking.'
const GUEST_EXPIRED_MESSAGE =
  'Your mobile verification has expired. Please verify your mobile number again.'

/**
 * Read login params from the entry URL before AppContextSync strips query params.
 * Logged in = both a phone number and a user id were passed by the app.
 */
function entryLoginFromSearch() {
  if (typeof window === 'undefined') return { mobile: '', loggedIn: false }
  const params = new URLSearchParams(window.location.search)
  const mobile = digits10(
    params.get('mobile') ||
      params.get('phone') ||
      params.get('phone_number') ||
      params.get('phoneNumber') ||
      '',
  )
  const userId =
    String(params.get('user_id') || params.get('userId') || '').trim() || getEntryUserId()
  return { mobile, loggedIn: /^\d{10}$/.test(mobile) && Boolean(userId) }
}

/**
 * Entry URL (same session params as `/journey`):
 *   /exhibition?user_id=…&mobile=…&src=android|ios&versionName=…&name=…&email=…&mbt=…
 * Logged in (user id + mobile in URL): mobile is locked, no OTP.
 * Guest: user types the mobile and must verify it with OTP before booking.
 */
export function ExhibitionPage() {
  const navigate = useAppNavigate()
  const setOrder = useSetAtom(orderAtom)
  const { user } = useAppSession()

  const userId = resolveEntryUserId(user?.userId)
  const [entry] = useState(entryLoginFromSearch)
  const mobileLocked = entry.loggedIn
  const webViewHome =
    typeof window !== 'undefined' &&
    isExhibitionWebViewHome(window.location.pathname, window.location.search)
  const [mobile, setMobile] = useState(() => (mobileLocked ? entry.mobile : ''))
  const [tickets, setTickets] = useState(1)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  // Guest OTP: `verifiedMobileNumber` is only set after backend confirmation and is
  // never cleared by edits — status is always derived by comparing with `mobile`.
  const [verifiedMobileNumber, setVerifiedMobileNumber] = useState('')
  // Guest token issued for `verifiedMobileNumber` — memory only, never persisted or logged.
  const guestSessionRef = useRef(null)
  const [otpRequestedMobileNumber, setOtpRequestedMobileNumber] = useState('')
  const [otpRequestId, setOtpRequestId] = useState('')
  const [otpOpen, setOtpOpen] = useState(false)
  const [otpSendState, setOtpSendState] = useState('idle')
  const [otpSendError, setOtpSendError] = useState('')
  const [otpResendAt, setOtpResendAt] = useState(0)
  const [mobileError, setMobileError] = useState('')
  const [viewTicketOpen, setViewTicketOpen] = useState(false)
  // v2.0: live server toggle from GET /api/config (`exhibitionGuestOtpRequired`, off by default).
  const [serverOtpRequired, setServerOtpRequired] = useState(null)
  // Bumped on every send/close so late responses for an older OTP are ignored.
  const otpSessionRef = useRef(0)

  useEffect(() => {
    resolveExhibitionMapOrigin({ refresh: true })
  }, [])

  useEffect(() => {
    if (mobileLocked) return undefined
    let active = true
    const ctrl = new AbortController()
    fetchExhibitionConfig({ signal: ctrl.signal })
      .then((cfg) => {
        if (active) setServerOtpRequired(Boolean(cfg?.exhibitionGuestOtpRequired))
      })
      .catch(() => {
        /* fall back to VITE_EXHIBITION_REQUIRE_OTP when /api/config is unreachable */
      })
    return () => {
      active = false
      ctrl.abort()
    }
  }, [mobileLocked])

  const otpRequired =
    !mobileLocked && (serverOtpRequired != null ? serverOtpRequired : exhibitionRequireOtp)
  const isMobileVerified =
    mobileLocked || !otpRequired || (mobile !== '' && mobile === verifiedMobileNumber)
  const mobileChangedAfterVerify =
    otpRequired && verifiedMobileNumber !== '' && mobile !== '' && !isMobileVerified
  const mobileFormatError =
    !mobileLocked && mobile.length === 10 && !isValidIndianMobile(mobile)
      ? INVALID_MOBILE_MESSAGE
      : ''

  const totals = exhibitionTotals({ tickets })
  const canInc = totals.tickets < EXHIBITION_MAX_TICKETS
  const ticketLabel = ticketsLabel(totals.tickets)

  const requestOtp = useCallback(async (target) => {
    otpSessionRef.current += 1
    const session = otpSessionRef.current
    setOtpRequestedMobileNumber(target)
    setOtpRequestId('')
    setOtpOpen(true)
    setOtpSendState('sending')
    setOtpSendError('')
    try {
      const res = await sendExhibitionOtp(target)
      if (session !== otpSessionRef.current) return
      // Only the newest OTP is valid server-side — always replace the request id.
      setOtpRequestId(res.otpRequestId)
      setOtpSendState('sent')
      setOtpResendAt(Date.now() + res.resendAfter * 1000)
    } catch (err) {
      if (session !== otpSessionRef.current) return
      setOtpSendState('error')
      setOtpSendError(err?.message || 'Could not send OTP. Please try again.')
      const wait = err?.status === 429 ? err.retryAfter || EXHIBITION_OTP_RESEND_SECONDS : 0
      setOtpResendAt(wait ? Date.now() + wait * 1000 : 0)
    }
  }, [])

  function clearGuestVerification() {
    guestSessionRef.current = null
    setVerifiedMobileNumber('')
  }

  function onVerifyMobile() {
    if (mobileLocked || otpSendState === 'sending') return
    if (!isValidIndianMobile(mobile)) {
      setMobileError(INVALID_MOBILE_MESSAGE)
      return
    }
    setMobileError('')
    if (isMobileVerified) return
    requestOtp(mobile)
  }

  async function onSubmitOtp(otp) {
    const session = otpSessionRef.current
    const target = otpRequestedMobileNumber
    let result
    try {
      result = await verifyExhibitionOtp({ mobile: target, otp, otpRequestId })
    } catch (err) {
      // Dead OTP (expired / replaced / out of attempts): allow an immediate resend.
      if (
        session === otpSessionRef.current &&
        (err?.status === 410 || (err?.status === 401 && err?.attemptsLeft === 0))
      ) {
        setOtpRequestId('')
        setOtpResendAt(0)
      }
      throw err
    }
    const { guestToken, expiresAt } = result
    if (session !== otpSessionRef.current) return
    // The OTP proves ownership of the number it was sent to, not the live input.
    guestSessionRef.current = { mobile: target, token: guestToken, expiresAt }
    setVerifiedMobileNumber(target)
    setError('')
    closeOtp()
  }

  function closeOtp() {
    otpSessionRef.current += 1
    setOtpOpen(false)
    setOtpSendState('idle')
    setOtpSendError('')
  }

  function onMobileInput(value) {
    const raw = String(value || '').replace(/\D/g, '')
    if (raw.length > 10) {
      setMobileError('Enter only the 10-digit number, without +91 or 0.')
      return
    }
    setMobile(raw)
    setMobileError('')
    if (error) setError('')
  }

  function validate() {
    if (!mobileLocked) {
      if (!isValidIndianMobile(mobile)) return INVALID_MOBILE_MESSAGE
      if (otpRequired) {
        if (mobile !== verifiedMobileNumber) {
          return mobileChangedAfterVerify ? CHANGED_MOBILE_MESSAGE : VERIFY_REQUIRED_MESSAGE
        }
        const session = guestSessionRef.current
        if (!session || session.mobile !== verifiedMobileNumber || session.expiresAt <= Date.now()) {
          clearGuestVerification()
          return GUEST_EXPIRED_MESSAGE
        }
      }
    } else {
      if (!userId) return 'User id is missing. Please reopen from the app.'
      if (!/^\d{10}$/.test(mobile)) {
        return 'Mobile number is missing. Please reopen from the app.'
      }
    }
    if (totals.tickets < 1) return 'Select at least one ticket'
    return ''
  }

  function onViewTicketsClick() {
    const knownMobile = isValidIndianMobile(mobile)
      ? mobile
      : isValidIndianMobile(verifiedMobileNumber)
        ? verifiedMobileNumber
        : ''
    if (knownMobile) {
      rememberExhibitionMobile(knownMobile)
      navigate(`${EXHIBITION_TICKETS}?mobile=${encodeURIComponent(knownMobile)}`)
      return
    }
    setViewTicketOpen(true)
  }

  async function onProceed() {
    if (busy) return
    const problem = validate()
    setError(problem)
    if (problem) return
    setBusy(true)
    try {
      // Guests with OTP required: mobile comes from the guest token server-side; no user_id is sent.
      // Guests with OTP disabled: send { mobile, tickets } with no user_id and no Authorization header.
      const input = mobileLocked
        ? { mobile, tickets, userId }
        : otpRequired
          ? {
              mobile: verifiedMobileNumber,
              tickets,
              guestToken: guestSessionRef.current.token,
            }
          : { mobile, tickets, guestNoOtp: true }
      if (input.mobile) rememberExhibitionMobile(input.mobile)
      const order = await createExhibitionOrderAndInitiatePg(input)
      if (order.mockConfirmed || !order.pgInitiate) {
        navigate(exhibitionSuccessPath(order.orderId), { replace: true })
        return
      }
      setOrder(order)
      navigate(EXHIBITION_PAYMENT, { replace: true })
    } catch (err) {
      if (!mobileLocked && err?.guestTokenExpired) {
        clearGuestVerification()
        setError(GUEST_EXPIRED_MESSAGE)
      } else {
        setError(err?.message || 'Could not start payment')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="ex">
      <header className="ex__header">
        {mobileLocked || webViewHome ? (
          <button
            type="button"
            className="ex__back"
            onClick={() => navigate(GOTO_HOME_PATH, { replace: true })}
            aria-label="Go back"
          >
            <ArrowBackIcon />
          </button>
        ) : (
          <span className="ex__brand">
            <img src={meeTicketLogo} alt="MeeTicket" className="ex__brand-logo" />
          </span>
        )}
        <h1 className="ex__title">{EXHIBITION.shortName}</h1>
        {!mobileLocked ? (
          <button
            type="button"
            className="ex__tickets-btn"
            onClick={onViewTicketsClick}
          >
            <TicketIcon size={16} color="#fff" />
            <span>View ticket</span>
          </button>
        ) : null}
      </header>

      <div className="ex__body">
        <section className="ex__card ex__card--event" aria-label="Event details">
          <span className="ex__badge">Entry Pass</span>
          <h2 className="ex__event-name">{EXHIBITION.name}</h2>
          <p className="ex__event-place">
            <PinIcon size={16} />
            <span>{EXHIBITION.area}, Hyderabad</span>
          </p>
          <hr className="ex__rule" />

          <div className="ex__notes">
            <h3 className="ex__notes-title">Important Notes</h3>
            <ul>
              {EXHIBITION.notes.map((note, i) => {
                const Icon = NOTE_ICONS[i] || ClockIcon
                return (
                  <li key={note}>
                    <Icon size={16} />
                    <span>{note}</span>
                  </li>
                )
              })}
            </ul>
          </div>

          <h3 className="ex__heading">Visitor Details</h3>
          {mobileLocked ? (
            <label className="ex__field is-locked">
              <PhoneIcon size={22} />
              <span className="ex__field-col">
                <span className="ex__field-label">Mobile Number</span>
                <input
                  value={mobile}
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  readOnly
                  disabled
                  aria-readonly
                  placeholder="Not available"
                  autoComplete="tel"
                />
              </span>
            </label>
          ) : (
            <>
              <div
                className={`ex__field ex__field--verify${
                  isMobileVerified ? ' is-verified' : ''
                }${mobileError || mobileFormatError ? ' is-invalid' : ''}`}
              >
                <PhoneIcon size={22} />
                <label className="ex__field-col" htmlFor="ex-mobile">
                  <span className="ex__field-label">
                    Mobile Number
                    {otpRequired ? (
                      <span
                        className={`ex__verify-status${isMobileVerified ? ' is-verified' : ''}`}
                      >
                        {isMobileVerified ? 'Verified' : 'Not Verified'}
                      </span>
                    ) : null}
                  </span>
                  <span className="ex__field-input">
                    <span className="ex__field-isd" aria-hidden="true">
                      +91
                    </span>
                    <input
                      id="ex-mobile"
                      value={mobile}
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      placeholder="10-digit mobile"
                      autoComplete="tel-national"
                      aria-describedby="ex-mobile-msg"
                      aria-invalid={mobileError || mobileFormatError ? true : undefined}
                      onChange={(event) => onMobileInput(event.target.value)}
                    />
                  </span>
                </label>
                {otpRequired ? (
                  isMobileVerified ? (
                    <span className="ex__verified-tick" aria-label="Mobile number verified">
                      <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                        <path
                          d="m3 7.2 2.6 2.6L11 4.4"
                          stroke="#fff"
                          strokeWidth="2"
                          fill="none"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="ex__verify-btn"
                      disabled={otpSendState === 'sending' || mobile.length === 0}
                      onClick={onVerifyMobile}
                    >
                      {otpSendState === 'sending' && !otpOpen ? 'Sending…' : 'Verify'}
                    </button>
                  )
                ) : null}
              </div>
              {otpRequired || mobileError || mobileFormatError ? (
                <p
                  id="ex-mobile-msg"
                  className={`ex__field-msg${
                    mobileError || mobileFormatError || mobileChangedAfterVerify ? ' is-error' : ''
                  }${otpRequired && isMobileVerified ? ' is-ok' : ''}`}
                  role={mobileError ? 'alert' : undefined}
                >
                  {mobileError ||
                    mobileFormatError ||
                    (mobileChangedAfterVerify ? CHANGED_MOBILE_MESSAGE : '') ||
                    (otpRequired && isMobileVerified
                      ? `+91 ${mobile} verified`
                      : 'Verify your mobile number with OTP to book tickets.')}
                </p>
              ) : null}
            </>
          )}
        </section>

        <section className="ex__card ex__card--tickets" aria-label="Number of tickets">
          <h3 className="ex__heading">Number of Tickets</h3>
          <Stepper
            label="Tickets"
            icon={<TicketIcon size={24} />}
            hint={`${formatInr(EXHIBITION.ticketPrice)} per ticket`}
            value={tickets}
            onChange={setTickets}
            canInc={canInc}
          />
        </section>

        <section className="ex__card ex__card--amount" aria-label="Amount to be paid">
          <h3 className="ex__heading">Amount to be Paid</h3>
          <div className="ex__row">
            <span>
              {totals.tickets} × {formatInr(EXHIBITION.ticketPrice)}
            </span>
            <span>{ticketLabel}</span>
          </div>
          <hr className="ex__rule ex__rule--amount" />
          <div className="ex__row ex__row--total">
            <span>Grand Total</span>
            <span>{formatInr(totals.amount)}</span>
          </div>
        </section>

        {error ? (
          <p className="ex__error" role="alert">
            {error}
          </p>
        ) : null}
      </div>

      <footer className="ex__footer">
        <div className="ex__total">
          <strong>{formatInr(totals.amount)}</strong>
          <span>{ticketLabel}</span>
        </div>
        <button
          type="button"
          className="ex__cta"
          disabled={busy || totals.tickets < 1}
          onClick={onProceed}
        >
          {busy ? 'Processing…' : 'Proceed to Book'}
        </button>
      </footer>

      {otpRequired && otpOpen ? (
        <ExhibitionOtpModal
          key={otpRequestedMobileNumber}
          targetMobile={otpRequestedMobileNumber}
          currentMobile={mobile}
          sendState={otpSendState}
          sendError={otpSendError}
          otpUsable={Boolean(otpRequestId)}
          resendAt={otpResendAt}
          onResend={() => requestOtp(otpRequestedMobileNumber)}
          onVerify={onSubmitOtp}
          onClose={closeOtp}
        />
      ) : null}

      {viewTicketOpen ? (
        <ExhibitionViewTicketModal
          onClose={() => setViewTicketOpen(false)}
          onSubmit={(num) => {
            setViewTicketOpen(false)
            setMobile(num)
            navigate(`${EXHIBITION_TICKETS}?mobile=${encodeURIComponent(num)}`)
          }}
        />
      ) : null}
    </div>
  )
}
