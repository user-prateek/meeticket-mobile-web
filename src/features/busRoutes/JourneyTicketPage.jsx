import { useEffect, useMemo, useState } from 'react'
import QRCode from 'react-qr-code'
import { useLocation } from 'react-router-dom'
import meeticketSeal from '../../assets/brands/meeticket.png'
import { BackIcon, CheckIcon, RefreshIcon } from '../../components/icons'
import { useAppNavigate } from '../../hooks/useAppNavigate'
import { TicketQrDisplay } from '../tickets/TicketQrDisplay'
import { TicketQrFlip } from '../tickets/TicketQrFlip'
import { fetchLiveBusTicket } from './api'
import { LiveBusMark } from './LiveBusMark'
import '../tickets/TicketsPage.qr-flip.css'
import './JourneyTicketPage.css'

function readQuery(search) {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)
  return {
    orderId: params.get('order') || params.get('order_id') || '',
    raw: params,
  }
}

function useCountdown(targetMs) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [])
  const left = Math.max(0, (targetMs || 0) - now)
  const hours = Math.floor(left / 3600000)
  const minutes = Math.floor((left % 3600000) / 60000)
  const seconds = Math.floor((left % 60000) / 1000)
  return [hours, minutes, seconds].map((part) => String(part).padStart(2, '0'))
}

function parseValidUntil(value) {
  if (!value) return null
  const raw = String(value)
  const iso = raw.includes('T') ? raw : raw.replace(' ', 'T')
  const ms = Date.parse(iso)
  return Number.isFinite(ms) ? ms : null
}

function MetaIcon({ kind }) {
  if (kind === 'date') {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="4" y="5" width="16" height="15" rx="2" stroke="currentColor" strokeWidth="1.8" />
        <path d="M8 3.5V7M16 3.5V7M4 10h16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    )
  }
  if (kind === 'seat') {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="8" r="3" stroke="currentColor" strokeWidth="1.8" />
        <path
          d="M6 19c1.2-3 3.2-4.5 6-4.5S16.8 16 18 19"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
    )
  }
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3" y="6" width="18" height="12" rx="2" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="9" cy="12" r="1.6" fill="currentColor" />
      <path d="M13 11h5M13 14h4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}

function LangChevron() {
  return (
    <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M6 3.5 10.5 8 6 12.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function StopPin() {
  return (
    <svg width="40" height="40" viewBox="0 0 34 34" fill="none" aria-hidden="true">
      <rect width="34" height="34" rx="17" fill="#E4F3FE" />
      <path
        d="M18.3242 16.4713C18.6914 16.1188 18.875 15.695 18.875 15.2C18.875 14.705 18.6914 14.2813 18.3242 13.9288C17.957 13.5763 17.5156 13.4 17 13.4C16.4844 13.4 16.043 13.5763 15.6758 13.9288C15.3086 14.2813 15.125 14.705 15.125 15.2C15.125 15.695 15.3086 16.1188 15.6758 16.4713C16.043 16.8238 16.4844 17 17 17C17.5156 17 17.957 16.8238 18.3242 16.4713ZM17 26C14.4844 23.945 12.6055 22.0363 11.3633 20.2738C10.1211 18.5113 9.5 16.88 9.5 15.38C9.5 13.13 10.2539 11.3375 11.7617 10.0025C13.2695 8.6675 15.0156 8 17 8C18.9844 8 20.7305 8.6675 22.2383 10.0025C23.7461 11.3375 24.5 13.13 24.5 15.38C24.5 16.88 23.8789 18.5113 22.6367 20.2738C21.3945 22.0363 19.5156 23.945 17 26Z"
        fill="#407AFE"
      />
    </svg>
  )
}

/**
 * Livebus success UI (`/livebus/ticket?order=ORD-…`).
 * Borrows journey orders `pg/status` (+ QR API); UI stays livebus-specific.
 */
export function JourneyTicketPage() {
  const location = useLocation()
  const navigate = useAppNavigate()
  const query = useMemo(() => readQuery(location.search), [location.search])
  const [ticket, setTicket] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [qrValidUntil, setQrValidUntil] = useState(null)
  const [qrKey, setQrKey] = useState(0)

  const targetMs = useMemo(() => {
    const fromQr = parseValidUntil(qrValidUntil)
    if (fromQr) return fromQr
    return parseValidUntil(ticket?.validUntil) || Date.now()
  }, [qrValidUntil, ticket?.validUntil])
  const [hours, minutes, seconds] = useCountdown(targetMs)
  const expired = targetMs <= Date.now()

  useEffect(() => {
    if (!query.orderId) {
      setError('Order is missing')
      setLoading(false)
      return undefined
    }
    let cancelled = false
    setLoading(true)
    setError('')
    fetchLiveBusTicket(query.orderId)
      .then((next) => {
        if (cancelled) return
        setTicket(next)
      })
      .catch((err) => {
        if (cancelled) return
        setError(err?.message || 'Could not load this ticket')
        setTicket(null)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [query.orderId])

  function goBack() {
    if (window.history.length > 1) {
      navigate(-1)
      return
    }
    navigate('/livebus')
  }

  function refreshQr() {
    if (expired) return
    setQrKey((key) => key + 1)
  }

  const qrFallback = ticket?.qrPayload || ticket?.reference || ticket?.orderId || 'meeticket'

  return (
    <section className="tk-page">
      <header className="tk-header">
        <button type="button" className="tk-back" onClick={goBack} aria-label="Go back">
          <BackIcon size={24} />
        </button>
        <h1>TGSRTC Hyderabad</h1>
        <button type="button" className="tk-lang" aria-label="Switch language">
          తెలుగు
          <LangChevron />
        </button>
      </header>

      <div className="tk-scroll">
        {loading ? <p className="tk-status">Loading your ticket…</p> : null}
        {error ? <p className="tk-status">{error}</p> : null}

        {ticket ? (
          <>
            <article className="tk-card">
              <div className="tk-meta">
                <span>
                  <MetaIcon kind="date" />
                  {ticket.date || '—'}
                </span>
                <span>
                  <MetaIcon kind="seat" />
                  X{ticket.seats}
                </span>
                <span>
                  <MetaIcon kind="id" />
                  ID: {ticket.passengerId || '—'}
                </span>
              </div>

              <div className="tk-valid">
                <div className="tk-valid__copy">
                  <p>{expired ? 'Ticket expired' : 'Ticket is Valid Till'}</p>
                  <div className="tk-clock" aria-label={`${hours} hours ${minutes} minutes ${seconds} seconds`}>
                    <div className="tk-clock__unit">
                      <b>{hours}</b>
                      <small>HRS</small>
                    </div>
                    <span className="tk-clock__colon" aria-hidden="true">
                      :
                    </span>
                    <div className="tk-clock__unit">
                      <b>{minutes}</b>
                      <small>MNS</small>
                    </div>
                    <span className="tk-clock__colon" aria-hidden="true">
                      :
                    </span>
                    <div className="tk-clock__unit">
                      <b>{seconds}</b>
                      <small>SECS</small>
                    </div>
                  </div>
                </div>
                <img className="tk-seal" src={meeticketSeal} alt="MeeTicket" />
              </div>

              <hr className="tk-divider" />

              <div className="tk-qr">
                <TicketQrFlip showScan={!expired}>
                  {ticket.useLocalQr || !ticket.reference ? (
                    <QRCode value={qrFallback} size={220} />
                  ) : (
                    <TicketQrDisplay
                      key={qrKey}
                      bookingReferenceNumber={ticket.reference}
                      fallbackPayload={qrFallback}
                      size={220}
                      className="tk-qr__display"
                      expired={expired}
                      onValidUntil={setQrValidUntil}
                    />
                  )}
                </TicketQrFlip>
              </div>

              <div className="tk-actions">
                <span className={`tk-valid-pill${expired ? ' is-expired' : ''}`}>
                  <i aria-hidden="true">
                    {expired ? '×' : <CheckIcon size={12} />}
                  </i>
                  {expired ? 'Expired' : 'Valid'}
                </span>
                <button type="button" onClick={refreshQr} disabled={expired}>
                  <RefreshIcon size={16} />
                  Refresh QR
                </button>
              </div>

              <p className="tk-note">
                <i aria-hidden="true">i</i>
                <span>Show this QR code at the entry gate/ validator for a smooth journey.</span>
              </p>
            </article>

            <article className="tk-card tk-ride">
              <div className="tk-ride__head">
                <div className="tk-ride__title">
                  <strong className="tk-ride__code">{ticket.code}</strong>
                  {ticket.category ? (
                    <span className="tk-ride__type">{String(ticket.category).toUpperCase()}</span>
                  ) : null}
                </div>
                <LiveBusMark />
              </div>

              <div className="tk-ride__stop">
                <span className="tk-pin" aria-hidden="true">
                  <StopPin />
                </span>
                <div className="tk-ride__text">
                  <span>Source Stop</span>
                  <strong>{ticket.boardingStop}</strong>
                </div>
              </div>

              <div className="tk-ride__stop is-dest">
                <span className="tk-pin" aria-hidden="true">
                  <StopPin />
                </span>
                <div className="tk-ride__text">
                  <span>Destination Stop</span>
                  <strong>{ticket.alightingStop}</strong>
                </div>
                <b className="tk-fare">₹{ticket.fareInr}</b>
              </div>
            </article>
          </>
        ) : null}
      </div>
    </section>
  )
}
