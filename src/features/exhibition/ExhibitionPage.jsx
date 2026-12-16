import { useState } from 'react'
import { useSetAtom } from 'jotai'
import { useLocation } from 'react-router-dom'
import {
  EXHIBITION,
  EXHIBITION_MAX_TICKETS,
  createExhibitionOrderAndInitiatePg,
  exhibitionTotals,
  formatInr,
  ticketsLabel,
} from '../../api/exhibition'
import { useAppNavigate } from '../../hooks/useAppNavigate'
import { useAppSession } from '../../hooks/useAppSession'
import { parseUserQuery, resolveEntryUserId } from '../../lib/userContext'
import { orderAtom } from '../../store/journey'
import {
  ArrowBackIcon,
  ClockIcon,
  DocIcon,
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

/**
 * Entry URL (same session params as `/journey`):
 *   /exhibition?user_id=…&mobile=…&src=android|ios&versionName=…&name=…&email=…&mbt=…
 * Captured into session by AppContextSync, then stripped from the address bar.
 */
export function ExhibitionPage() {
  const navigate = useAppNavigate()
  const setOrder = useSetAtom(orderAtom)
  const { user } = useAppSession()

  const location = useLocation()
  const fromQuery = parseUserQuery(location.search)
  // user_id + mobile come from the entry URL, captured into the session — not editable.
  const userId = resolveEntryUserId(user?.userId || fromQuery?.userId)
  const rawMobile = user?.mobile || fromQuery?.mobile || ''
  const mobile = String(rawMobile).replace(/\D/g, '').slice(-10)
  const [tickets, setTickets] = useState(1)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const totals = exhibitionTotals({ tickets })
  const canInc = totals.tickets < EXHIBITION_MAX_TICKETS
  const ticketLabel = ticketsLabel(totals.tickets)

  function validate() {
    if (!userId) return 'User id is missing. Please reopen from the app.'
    if (!/^\d{10}$/.test(mobile)) return 'Mobile number is missing. Please reopen from the app.'
    if (totals.tickets < 1) return 'Select at least one ticket'
    return ''
  }

  async function onProceed() {
    if (busy) return
    const problem = validate()
    setError(problem)
    if (problem) return
    setBusy(true)
    try {
      const order = await createExhibitionOrderAndInitiatePg({ mobile, tickets, userId })
      if (order.mockConfirmed || !order.pgInitiate) {
        navigate(`/exhibition/success?order=${encodeURIComponent(order.orderId)}`, {
          replace: true,
        })
        return
      }
      setOrder(order)
      navigate('/payment?flow=exhibition', { replace: true })
    } catch (err) {
      setError(err?.message || 'Could not start payment')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="ex">
      <header className="ex__header">
        <button type="button" className="ex__back" onClick={() => navigate(-1)} aria-label="Go back">
          <ArrowBackIcon />
        </button>
        <h1 className="ex__title">{EXHIBITION.shortName}</h1>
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
              <li>
                <DocIcon size={16} />
                <span>GST: {EXHIBITION.gst}</span>
              </li>
            </ul>
          </div>

          <h3 className="ex__heading">Visitor Details</h3>
          <label className="ex__field">
            <PhoneIcon size={22} />
            <span className="ex__field-col">
              <span className="ex__field-label">Mobile Number</span>
              <input
                value={mobile}
                type="tel"
                inputMode="numeric"
                readOnly
                aria-readonly="true"
                tabIndex={-1}
                placeholder="Not available"
                autoComplete="tel"
              />
            </span>
          </label>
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
    </div>
  )
}
