import { useEffect, useRef, useState } from 'react'
import { useSetAtom } from 'jotai'
import { useSearchParams } from 'react-router-dom'
import { showAlertAtom } from '../../store/alert'
import QRCode from 'react-qr-code'
import {
  EXHIBITION,
  EXHIBITION_PREVIEW_BOOKING,
  bookingTicketCount,
  fetchExhibitionOrder,
  formatExhibitionValidDate,
  hasExhibitionMapOrigin,
  openExhibitionMapDirections,
  prefetchExhibitionMapOrigin,
  ticketsLabel,
} from '../../api/exhibition'
import { GOTO_HOME_PATH } from '../../lib/appContext'
import { useAppNavigate } from '../../hooks/useAppNavigate'
import { downloadExhibitionTicket } from './ticketImage'
import { ArrowBackIcon, CheckIcon, DownloadIcon, MapIcon, PinIcon, QrScanIcon } from './icons'
import './ExhibitionPage.css'

const VALID_STATUSES = new Set(['VALID', 'CONFIRMED'])

/**
 * Shareable via `?order=<orderId>` — GET /api/exhibition/orders/{orderId} reloads ticket + QR.
 * Pass `view=1` when opening later (e.g. from bookings) to hide the post-payment
 * “Booking Confirmed!” message and only show the entry pass.
 */
export function ExhibitionSuccessPage() {
  const navigate = useAppNavigate()
  const showAlert = useSetAtom(showAlertAtom)
  const [params] = useSearchParams()
  const orderId = String(params.get('order') || '').trim()
  const isPreview = params.get('preview') === '1' || (import.meta.env.DEV && !orderId)
  const isViewOnly =
    params.get('view') === '1' || params.get('view') === 'true' || params.get('ticket') === '1'

  const [state, setState] = useState({
    loading: Boolean(orderId) && !isPreview,
    booking: isPreview ? EXHIBITION_PREVIEW_BOOKING : null,
    error: '',
  })

  useEffect(() => {
    if (isPreview || !orderId) return undefined
    const controller = new AbortController()
    fetchExhibitionOrder(orderId, { signal: controller.signal })
      .then((booking) => {
        if (!booking) {
          setState({ loading: false, booking: null, error: 'Booking not found.' })
          return
        }
        setState({ loading: false, booking, error: '' })
      })
      .catch((err) => {
        if (err?.name === 'AbortError') return
        setState({ loading: false, booking: null, error: err?.message || 'Could not load ticket' })
      })
    return () => controller.abort()
  }, [orderId, isPreview])

  useEffect(() => {
    prefetchExhibitionMapOrigin()
  }, [])

  const qrRef = useRef(null)
  const [saving, setSaving] = useState(false)
  const { loading, booking, error } = state
  const valid = Boolean(booking && VALID_STATUSES.has(String(booking.status || '').toUpperCase()))
  const displayBookingId = booking?.bookingId || booking?.booking_id || booking?.orderId
  const validForDate = formatExhibitionValidDate(booking?.booked_at || booking?.bookedAt)

  async function onDownload() {
    if (saving || !booking) return
    setSaving(true)
    try {
      await downloadExhibitionTicket({
        booking,
        qrSvgEl: qrRef.current?.querySelector('svg'),
        valid: Boolean(valid),
      })
    } catch (err) {
      showAlert({ msg: err?.message || 'Could not save ticket', error: true })
    } finally {
      setSaving(false)
    }
  }

  function onMapDirection() {
    if (hasExhibitionMapOrigin()) {
      openExhibitionMapDirections()
      return
    }
    prefetchExhibitionMapOrigin().then((origin) => {
      openExhibitionMapDirections(origin)
    })
  }

  function onBack() {
    if (typeof window !== 'undefined' && window.history.state?.idx > 0) {
      navigate(-1)
      return
    }
    navigate(GOTO_HOME_PATH)
  }

  return (
    <div className="ex-success">
      <header className="ex__header">
        <button
          type="button"
          className="ex__back"
          onClick={onBack}
          aria-label="Go back"
        >
          <ArrowBackIcon />
        </button>
        <h1 className="ex__title">Entry Pass</h1>
      </header>

      <div className="ex-success__body">
        {loading ? (
          <p className="ex-success__state" role="status">
            Loading your ticket…
          </p>
        ) : !booking ? (
          <p className="ex-success__state" role="alert">
            {error || 'Booking not found.'}
          </p>
        ) : (
          <>
            {!isViewOnly ? (
              <>
                <div className="ex-success__halo" aria-hidden="true">
                  <span className="ex-success__tick">
                    <CheckIcon size={26} />
                  </span>
                </div>
                <h2 className="ex-success__headline">Booking Confirmed!</h2>
                <p className="ex-success__sub">
                  Your transaction completed successfully.
                  <br />
                  Your booking ID is <strong>{displayBookingId}.</strong>
                </p>
              </>
            ) : null}

            <section className="ex-success__pass" aria-label="Entry pass">
              <div className="ex-success__pass-top">
                <div className="ex-success__pass-copy">
                  <h3>Your Entry QR Code</h3>
                  <p>
                    {EXHIBITION.area} · {ticketsLabel(bookingTicketCount(booking))}
                  </p>
                </div>
                <span className={`ex-success__valid${valid ? '' : ' is-invalid'}`}>
                  {valid ? 'VALID' : String(booking.status || 'INVALID').toUpperCase()}
                </span>
                <button
                  type="button"
                  className="ex-success__dl"
                  onClick={onDownload}
                  disabled={saving}
                  aria-label="Download ticket"
                >
                  <DownloadIcon size={18} />
                </button>
              </div>
              <hr className="ex-success__rule" />

              <div
                className={`ex-success__qr${valid ? '' : ' is-invalid'}`}
                ref={qrRef}
              >
                {booking.qr || booking.qrValue ? (
                  <QRCode
                    value={String(booking.qr || booking.qrValue)}
                    size={180}
                    style={{ height: 'auto', maxWidth: '100%', width: '100%' }}
                    viewBox="0 0 180 180"
                  />
                ) : (
                  <p className="ex-success__qr-pending">QR code will appear once payment is confirmed.</p>
                )}
              </div>
              {booking.booking_id || displayBookingId ? (
                <p className="ex-success__booking-code">{booking.booking_id || displayBookingId}</p>
              ) : null}

              <p className="ex-success__chip">
                <QrScanIcon size={20} color="#ff6111" />
                <span>Show this QR code at the entry gate</span>
              </p>
              {validForDate ? (
                <p className="ex-success__valid-for">Valid for {validForDate}</p>
              ) : null}
              <hr className="ex-success__rule ex-success__rule--lower" />

              <div className="ex-success__venue">
                <PinIcon size={18} />
                <div>
                  <h4>{EXHIBITION.venue}</h4>
                  <p>{EXHIBITION.address}</p>
                </div>
              </div>
              <button type="button" className="ex-success__map" onClick={onMapDirection}>
                <MapIcon size={18} />
                <span>Map Direction</span>
              </button>
            </section>
          </>
        )}
      </div>

      <footer className="ex-success__footer">
        <button type="button" className="ex-success__cta" onClick={() => navigate(GOTO_HOME_PATH)}>
          Go To Home
        </button>
      </footer>
    </div>
  )
}
