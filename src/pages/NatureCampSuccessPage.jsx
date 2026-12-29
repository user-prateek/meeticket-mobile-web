import { useEffect } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import dropServiceImage from '../assets/deccanwood/drop-service.png'
import pickupServiceImage from '../assets/deccanwood/pickup-service.png'
import { CalendarIcon, FoldedMapIcon } from '../features/deccanwood/components/icons'
import '../features/deccanwood/components/deccanwoodShared.css'
import { formatForestDate } from '../features/deccanwood/lib/bookingState'
import { ParkPriceSummary } from '../features/natureCamps/components/ParkPriceSummary'
import {
  hasParkCoords,
  natureCampRidePath,
  openParkMap,
  resolveNatureCampMobile,
} from '../features/natureCamps/lib/natureCampPlace'
import { clearNatureCampRideReturn } from '../features/natureCamps/lib/natureCampRideReturn'
import { loadConfirmedParkBooking, loadParkPayment } from '../features/natureCamps/lib/parkBookingState'
import { parkQrSrc } from '../features/natureCamps/lib/parkMap'
import { useParkTicket } from '../features/natureCamps/lib/useParkTicket'
import './ForestSuccessPage.css'
import './NatureCampSuccessPage.css'

export function NatureCampSuccessPage() {
  const { parkId } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const payment = loadParkPayment()
  const bookingId =
    params.get('bookingId') || (payment?.parkId === parkId ? payment.bookingId : '') || ''
  const confirmed = bookingId ? loadConfirmedParkBooking(bookingId) : null
  const { ticket, park, error, retry } = useParkTicket(bookingId, parkId)

  useEffect(() => {
    clearNatureCampRideReturn()
  }, [])

  const bookedParkId = ticket?.parkId || confirmed?.parkId || parkId
  const orderId = ticket?.orderId || confirmed?.orderId || ''
  const parkName = ticket?.parkName || confirmed?.parkName || park?.parkName || 'Park booking'
  const image = confirmed?.image || park?.image || ''
  const date = String(ticket?.bookingDate || confirmed?.bookingDate || '').slice(0, 10)
  const mobile = resolveNatureCampMobile(bookingId)
  const tickets = ticket?.ticketCount || 0
  const total = ticket?.totalAmount ?? confirmed?.totalAmount ?? 0
  const message = bookingId ? error || 'Loading ticket…' : 'Booking reference is missing.'

  function openRideService(service) {
    navigate(natureCampRidePath(bookedParkId, service, bookingId))
  }

  return (
    <section className="dw-success nc-success">
      <div className="dw-success__hero">
        <div className="dw-success__check" aria-hidden="true">
          ✓
        </div>
        <h1>Booking Confirmed</h1>
        <p>Your park tickets are confirmed. Show the QR code at the entrance.</p>
      </div>

      <div className="dw-success__services">
        <button type="button" className="dw-success__service" onClick={() => openRideService('pickup')}>
          <img src={pickupServiceImage} alt="" draggable={false} />
          <span>Pickup Service</span>
        </button>
        <button
          type="button"
          className="dw-success__service is-drop"
          onClick={() => openRideService('drop')}
        >
          <img src={dropServiceImage} alt="" draggable={false} />
          <span>Drop Service</span>
        </button>
      </div>

      <div className="dw-success__id">Order ID : {orderId || '—'}</div>
      {bookingId ? <div className="dw-success__id">Booking ID : {bookingId}</div> : null}

      <div className="dw-success__qr-card">
        <div className="dw-success__qr">
          {ticket?.qrCode ? (
            <img src={parkQrSrc(ticket.qrCode)} alt="Booking QR code" width={168} height={168} />
          ) : (
            <p>{ticket ? 'QR code is unavailable for this booking.' : message}</p>
          )}
        </div>
        {error ? (
          <button type="button" className="nc-success__link" onClick={retry}>
            Try again
          </button>
        ) : null}
      </div>

      <section className="dw-success__summary">
        <div className={`dw-success__park${image ? '' : ' nc-no-image'}`}>
          {image ? <img src={image} alt="" draggable={false} /> : null}
          <div>
            <strong>{parkName}</strong>
            <span>{park?.city || confirmed?.city || 'Telangana'}</span>
          </div>
        </div>

        <div className="dw-success__line">
          <CalendarIcon size={16} />
          <span>{formatForestDate(date)}</span>
        </div>
        {mobile ? (
          <div className="dw-success__line">
            <span>{mobile}</span>
          </div>
        ) : null}
        {ticket ? (
          <div className="dw-success__line">
            <span>
              {tickets} Ticket{tickets === 1 ? '' : 's'} · {ticket.facilities.length} Facilit
              {ticket.facilities.length === 1 ? 'y' : 'ies'}
            </span>
          </div>
        ) : null}
        {confirmed?.paymentMode ? (
          <div className="dw-success__line">
            <span>{confirmed.paymentMode}</span>
          </div>
        ) : null}

        <button
          type="button"
          className="dw-success__map"
          disabled={!hasParkCoords(park)}
          onClick={() => openParkMap(park)}
        >
          <FoldedMapIcon size={15} />
          View on Map
        </button>
      </section>

      <ParkPriceSummary groups={ticket?.facilities || []} totalAmount={total} />

      {bookingId ? (
        <button
          type="button"
          className="nc-success__link"
          onClick={() => navigate(`/nature-camps/ticket/${encodeURIComponent(bookingId)}`)}
        >
          View Ticket
        </button>
      ) : null}

      <button type="button" className="dw-success__home" onClick={() => navigate('/deccanwood-view')}>
        Back to Home
      </button>
    </section>
  )
}
