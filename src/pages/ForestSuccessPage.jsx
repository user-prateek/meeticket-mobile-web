import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { fetchTicket } from '../features/deccanwood/api/booking'
import { PriceSummaryCard } from '../features/deccanwood/components/PriceSummaryCard'
import { CalendarIcon, FoldedMapIcon } from '../features/deccanwood/components/icons'
import '../features/deccanwood/components/deccanwoodShared.css'
import { formatForestDate, formatForestMoney, loadBookingState } from '../features/deccanwood/lib/bookingState'
import { dateOnly } from '../features/deccanwood/lib/stayPrice'
import { notifyBookingResult } from '../features/deccanwood/lib/nativeBridge'
import { clearDeccanwoodRideReturn } from '../features/deccanwood/lib/rideRedirect'
import pickupServiceImage from '../assets/deccanwood/pickup-service.png'
import dropServiceImage from '../assets/deccanwood/drop-service.png'
import './ForestSuccessPage.css'

function qrSrc(value) {
  const raw = String(value || '').trim()
  if (!raw) return ''
  if (raw.startsWith('data:')) return raw
  return `data:image/png;base64,${raw}`
}

export function ForestSuccessPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const booking = loadBookingState()
  const orderId = searchParams.get('orderId') || booking.orderId || ''
  const [ticket, setTicket] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    clearDeccanwoodRideReturn()
  }, [])

  useEffect(() => {
    if (!orderId) {
      setError('Booking reference is missing.')
      return undefined
    }
    let ignore = false
    fetchTicket(orderId)
      .then((payload) => {
        if (ignore) return
        setTicket(payload)
        const bookingId =
          payload?.bookingItems?.[0]?.bookingId || payload?.bookingId || ''
        notifyBookingResult({
          status: 'SUCCESS',
          orderId,
          bookingId,
          paymentStatus: 'TXN_SUCCESS',
        })
      })
      .catch((err) => {
        if (!ignore) setError(err?.message || 'Could not load the ticket')
      })
    return () => {
      ignore = true
    }
  }, [orderId])

  const item = ticket?.bookingItems?.[0] || {}
  const nights = item.checkIn && item.checkOut ? Math.max(1, (new Date(item.checkOut) - new Date(item.checkIn)) / 86400000) : booking.nights || 1
  const guests = Number(item.noOfPersons) || booking.guests || 0
  const cottages = Number(item.roomCount) || booking.cottages || 1
  const cottageLine = Number(ticket?.totalTariff ?? item.totalTariff) || 0
  const taxes = 0
  const guestLine = 0
  const total = Number(ticket?.totalAfterDiscount ?? item.amountAfterDiscount) || cottageLine

  function openMap() {
    const lat = booking.location?.lat
    const lng = booking.location?.lng
    if (!lat || !lng) return
    window.open(`https://www.google.com/maps/search/?api=1&query=${lat},${lng}`, '_blank')
  }

  function openRideService(service) {
    const next = new URLSearchParams()
    if (orderId) next.set('orderId', orderId)
    const query = next.toString()
    navigate(`/deccanwood-view/${service}${query ? `?${query}` : ''}`)
  }

  return (
    <section className="dw-success">
      <div className="dw-success__hero">
        <div className="dw-success__check" aria-hidden="true">
          ✓
        </div>
        <h1>Booking Confirmed</h1>
        <p>A confirmation has been sent to your email and mobile number.</p>
      </div>

      <div className="dw-success__services">
        <button
          type="button"
          className="dw-success__service"
          onClick={() => openRideService('pickup')}
        >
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
      {item.bookingId ? <div className="dw-success__id">Booking ID : {item.bookingId}</div> : null}

      <div className="dw-success__qr-card">
        <div className="dw-success__qr">
          {ticket?.qrCodeBase64 ? (
            <img src={qrSrc(ticket.qrCodeBase64)} alt="Booking QR code" width={168} height={168} />
          ) : (
            <p>{error || 'Loading ticket…'}</p>
          )}
        </div>
      </div>

      <section className="dw-success__summary">
        <div className="dw-success__park">
          {item.houseImageUrl || booking.image ? (
            <img src={item.houseImageUrl || booking.image} alt="" draggable={false} />
          ) : null}
          <div>
            <strong>{item.packageName || booking.destinationName || 'Forest Safari Package'}</strong>
            <span>{item.roomName || booking.cottageName || ''}</span>
          </div>
        </div>

        <div className="dw-success__line">
          <CalendarIcon size={16} />
          <span>
            {formatForestDate(dateOnly(item.checkIn) || booking.checkIn)} –{' '}
            {formatForestDate(dateOnly(item.checkOut) || booking.checkOut)} | {Math.round(nights)} Night
            {Math.round(nights) === 1 ? '' : 's'}
          </span>
        </div>
        <div className="dw-success__line">
          <span>{item.fullName || ''}</span>
        </div>
        <div className="dw-success__line">
          <span>{item.mobileNumber || ''}</span>
        </div>
        <div className="dw-success__line">
          <span>{item.emailId || ''}</span>
        </div>
        <div className="dw-success__line">
          <span>
            {guests} Guest{guests === 1 ? '' : 's'} · {cottages} Cottage{cottages === 1 ? '' : 's'}
          </span>
        </div>
        {item.paymentMode ? (
          <div className="dw-success__line">
            <span>{item.paymentMode}</span>
          </div>
        ) : null}

        <button type="button" className="dw-success__map" onClick={openMap}>
          <FoldedMapIcon size={15} />
          View on Map
        </button>
      </section>

      <PriceSummaryCard
        nights={Math.round(nights) || 1}
        cottages={cottages}
        guests={guests || 1}
        cottageLine={cottageLine}
        guestLine={guestLine}
        taxes={taxes}
        totalAmount={total}
      />
      {ticket?.totalDiscount ? (
        <p className="dw-success__id">Discount {formatForestMoney(ticket.totalDiscount)}</p>
      ) : null}

      <button type="button" className="dw-success__home" onClick={() => navigate('/deccanwood-view')}>
        Back to Home
      </button>
    </section>
  )
}
