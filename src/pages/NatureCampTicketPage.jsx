import { useNavigate, useParams } from 'react-router-dom'
import { ForestAppBar } from '../features/deccanwood/components/ForestAppBar'
import '../features/deccanwood/components/deccanwoodShared.css'
import { formatForestDate } from '../features/deccanwood/lib/bookingState'
import { ParkPriceSummary } from '../features/natureCamps/components/ParkPriceSummary'
import {
  hasParkCoords,
  natureCampSuccessPath,
  openParkMap,
} from '../features/natureCamps/lib/natureCampPlace'
import { parkQrSrc } from '../features/natureCamps/lib/parkMap'
import { useParkTicket } from '../features/natureCamps/lib/useParkTicket'
import './NatureCampTicketPage.css'

function formatDateTime(value) {
  const raw = String(value || '')
  const date = new Date(raw)
  if (!raw || Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function NatureCampTicketPage() {
  const { bookingId } = useParams()
  const navigate = useNavigate()
  const { ticket, park, error, retry } = useParkTicket(bookingId)

  function goBack() {
    navigate(ticket?.parkId ? natureCampSuccessPath(ticket.parkId, bookingId) : '/deccanwood-view')
  }

  return (
    <section className="nc-ticket">
      <ForestAppBar title="Transaction Successful" onBack={goBack} />
      <div className="nc-ticket__body">
        {error ? (
          <>
            <p className="nc-ticket__error" role="alert">
              {error}
            </p>
            <button type="button" onClick={retry}>
              Try again
            </button>
          </>
        ) : null}
        {!ticket && !error ? <p role="status">Loading ticket…</p> : null}
        {ticket ? (
          <>
            <h2>{ticket.parkName || 'Park ticket'}</h2>
            {ticket.qrCode ? (
              <div className="nc-ticket__qr">
                <img src={parkQrSrc(ticket.qrCode)} alt="Ticket QR" width={168} height={168} />
              </div>
            ) : null}
            <p>Booking ID: {ticket.bookingId}</p>
            {ticket.orderId ? <p>Order ID: {ticket.orderId}</p> : null}
            <p>Booked on: {formatDateTime(ticket.createdDate || ticket.bookingDate)}</p>
            <p>Valid till: {formatForestDate(ticket.bookingDate.slice(0, 10))}</p>
            {hasParkCoords(park) ? (
              <button type="button" onClick={() => openParkMap(park)}>
                How to reach location
              </button>
            ) : null}
            <div className="nc-ticket__summary">
              <ParkPriceSummary
                title="Booking Details"
                groups={ticket.facilities}
                totalAmount={ticket.totalAmount}
              />
            </div>
          </>
        ) : null}
      </div>
    </section>
  )
}
