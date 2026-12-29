import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import '../features/deccanwood/components/deccanwoodShared.css'
import { fetchParkHolidays } from '../features/natureCamps/api/parkApi'
import { ParkCalendar } from '../features/natureCamps/components/ParkCalendar'
import { natureCampBookPath, resolveNatureCamp } from '../features/natureCamps/lib/natureCampPlace'
import {
  emptyParkBooking,
  loadParkBooking,
  loadSelectedPark,
  saveParkBooking,
} from '../features/natureCamps/lib/parkBookingState'
import { firstBookableDate, isBookableDate } from '../features/natureCamps/lib/parkDates'
import { mapParkHolidays } from '../features/natureCamps/lib/parkMap'
import { grandTotal } from '../features/natureCamps/lib/parkPrice'

function draftFor(parkId) {
  const booking = loadParkBooking()
  return booking.parkId === parkId && !booking.completed ? booking : null
}

export function NatureCampCalendarPage() {
  const { parkId } = useParams()
  const navigate = useNavigate()
  const [park, setPark] = useState(() => {
    const stored = loadSelectedPark()
    return stored.parkId === parkId ? stored : {}
  })
  const [holidays, setHolidays] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const draft = draftFor(parkId)

  useEffect(() => {
    const controller = new AbortController()
    fetchParkHolidays(parkId, { signal: controller.signal })
      .then((raw) => {
        if (controller.signal.aborted) return
        setHolidays(mapParkHolidays(raw))
        setError('')
      })
      .catch((err) => {
        if (controller.signal.aborted || err?.name === 'AbortError') return
        setError(err?.message || 'Could not load available dates.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })

    if (loadSelectedPark().parkId !== parkId) {
      resolveNatureCamp(parkId, { signal: controller.signal })
        .then((found) => {
          if (!controller.signal.aborted && found) setPark(found)
        })
        .catch(() => undefined)
    }
    return () => controller.abort()
  }, [parkId, reloadKey])

  function retry() {
    setError('')
    setLoading(true)
    setReloadKey((key) => key + 1)
  }

  function apply(bookingDate) {
    const current = draftFor(parkId) || emptyParkBooking()
    const selection = current.selection || {}
    saveParkBooking({
      ...emptyParkBooking(),
      ...current,
      parkId,
      parkName: park.parkName || current.parkName || '',
      image: park.image || current.image || '',
      city: park.city || current.city || '',
      departmentId: park.departmentId ?? current.departmentId ?? null,
      latitude: park.latitude ?? current.latitude ?? null,
      longitude: park.longitude ?? current.longitude ?? null,
      bookingDate,
      selection,
      totalAmount: grandTotal(selection),
      locked: false,
      completed: false,
    })
    navigate(natureCampBookPath(parkId))
  }

  const initialDate = holidays
    ? isBookableDate(draft?.bookingDate, holidays)
      ? draft.bookingDate
      : firstBookableDate(holidays)
    : ''

  return (
    <ParkCalendar
      parkName={park.parkName || draft?.parkName || ''}
      holidays={holidays}
      initialDate={initialDate}
      loading={loading}
      error={error}
      onRetry={retry}
      onBack={() => navigate('/deccanwood-view')}
      onApply={apply}
    />
  )
}
