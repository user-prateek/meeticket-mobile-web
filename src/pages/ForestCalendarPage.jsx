import { useMemo } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ForestCalendarPanel } from '../features/deccanwood/components/ForestCalendarPanel'
import '../features/deccanwood/components/deccanwoodShared.css'
import { loadBookingState, saveBookingState } from '../features/deccanwood/lib/bookingState'
import { resolveStayDates } from '../features/deccanwood/lib/stayPrice'
import './ForestCalendarPage.css'

export function ForestCalendarPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const booking = loadBookingState()
  const destinationId = searchParams.get('destinationId') || booking.destinationId || null

  const dates = resolveStayDates(booking.checkIn, booking.checkOut)
  const startFrom = useMemo(
    () => new Date(`${dates.checkIn}T12:00:00`),
    [dates.checkIn],
  )

  function returnToPackages(extra = {}) {
    const from = searchParams.get('from')
    const parkId = searchParams.get('parkId') || booking.parkId || '1'
    const params = new URLSearchParams({ parkId: String(parkId), ...extra })
    if (from === 'search') params.set('search', '1')
    navigate(`/deccanwood-view/packages?${params.toString()}`, { replace: true })
  }

  function goBack() {
    returnToPackages()
  }

  function onApply({ checkIn, checkOut, nights, price }) {
    saveBookingState({
      checkIn,
      checkOut,
      date: checkIn,
      nights,
      destinationId: destinationId || booking.destinationId,
      packageId: booking.packageId || destinationId || booking.destinationId,
      packageName: booking.packageName || booking.destinationName,
      description: booking.description || null,
      price: price ?? booking.price,
      cottagePrice: price ?? booking.cottagePrice,
    })

    const next = searchParams.get('next')
    if (next === 'detail' && destinationId) {
      navigate(`/deccanwood-view/package/${encodeURIComponent(destinationId)}`, { replace: true })
      return
    }

    returnToPackages()
  }

  return (
    <ForestCalendarPanel
      title={searchParams.get('field') === 'checkOut' ? 'End Date' : 'Starting Date'}
      initialCheckIn={dates.checkIn}
      initialCheckOut={dates.checkOut}
      monthCount={6}
      startFrom={startFrom}
      priceByDate={null}
      onBack={goBack}
      onApply={onApply}
    />
  )
}
