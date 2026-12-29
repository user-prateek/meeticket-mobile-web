import { useEffect, useState } from 'react'
import { fetchParkBookingDetails } from '../api/parkApi'
import { resolveNatureCamp } from './natureCampPlace'
import { loadConfirmedParkBooking } from './parkBookingState'
import { mapTicketDetails } from './parkMap'

export function useParkTicket(bookingId, fallbackParkId = '') {
  const [ticket, setTicket] = useState(null)
  const [park, setPark] = useState(() => (bookingId ? loadConfirmedParkBooking(bookingId) : null))
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    if (!bookingId) return undefined
    const controller = new AbortController()
    const { signal } = controller
    fetchParkBookingDetails(bookingId, { signal })
      .then((raw) => {
        if (signal.aborted) return
        const mapped = mapTicketDetails(raw, bookingId)
        setTicket(mapped)
        setError('')
        const parkId = mapped.parkId || fallbackParkId
        if (!parkId) return
        resolveNatureCamp(parkId, { bookingId, signal })
          .then((found) => {
            if (!signal.aborted && found) setPark(found)
          })
          .catch(() => undefined)
      })
      .catch((err) => {
        if (signal.aborted || err?.name === 'AbortError') return
        setError(err?.message || 'Could not load the ticket')
      })
    return () => controller.abort()
  }, [bookingId, fallbackParkId, reloadKey])

  function retry() {
    setError('')
    setReloadKey((key) => key + 1)
  }

  return { ticket, park, error, retry }
}
