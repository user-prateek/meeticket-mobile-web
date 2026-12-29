import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { BookingFooterBar } from '../features/deccanwood/components/BookingFooterBar'
import { ForestAppBar } from '../features/deccanwood/components/ForestAppBar'
import { CalendarIcon, LocationPinIcon } from '../features/deccanwood/components/icons'
import '../features/deccanwood/components/deccanwoodShared.css'
import { fetchParkDetails, fetchParkHolidays } from '../features/natureCamps/api/parkApi'
import { ParkCalendarPopup } from '../features/natureCamps/components/ParkCalendar'
import { ParkFacilityCard } from '../features/natureCamps/components/ParkFacilityCard'
import { ParkPriceSummary } from '../features/natureCamps/components/ParkPriceSummary'
import {
  hasParkCoords,
  natureCampCalendarPath,
  natureCampPaymentPath,
  openParkMap,
  resolveNatureCamp,
} from '../features/natureCamps/lib/natureCampPlace'
import {
  loadParkBooking,
  loadSelectedPark,
  saveParkBooking,
} from '../features/natureCamps/lib/parkBookingState'
import {
  HOLIDAY_MESSAGE,
  facilityAllowedOnDate,
  formatParkDate,
  formatParkTiming,
  isBookableDate,
  isDateBlocked,
  isoDate,
} from '../features/natureCamps/lib/parkDates'
import { mapParkDetails, mapParkHolidays } from '../features/natureCamps/lib/parkMap'
import {
  grandTotal,
  guideSelectionError,
  reconcileSelection,
  selectionGroups,
  ticketCount,
  updateSelection,
} from '../features/natureCamps/lib/parkPrice'
import './NatureCampBookPage.css'

const REFUND_POLICY =
  'This booking is non refundable and cannot be cancelled or modified once confirmed.'

function initialPark(parkId) {
  const stored = loadSelectedPark()
  if (stored.parkId === parkId) return stored
  const booking = loadParkBooking()
  return booking.parkId === parkId ? booking : {}
}

export function NatureCampBookPage() {
  const { parkId } = useParams()
  const navigate = useNavigate()
  const [stored] = useState(() => {
    const booking = loadParkBooking()
    return booking.parkId === parkId && !booking.completed ? booking : null
  })
  const [park, setPark] = useState(() => initialPark(parkId))
  const [detail, setDetail] = useState(null)
  const [holidays, setHolidays] = useState(null)
  const [bookingDate, setBookingDate] = useState(stored?.bookingDate || '')
  const [draft, setDraft] = useState(stored?.selection || {})
  const [openFacility, setOpenFacility] = useState(
    () => Object.values(stored?.selection || {})[0]?.facilityId || '',
  )
  const [calendarOpen, setCalendarOpen] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    if (!stored?.bookingDate) {
      navigate(natureCampCalendarPath(parkId), { replace: true })
      return undefined
    }
    const controller = new AbortController()
    Promise.all([
      fetchParkDetails(parkId, { signal: controller.signal }),
      fetchParkHolidays(parkId, { signal: controller.signal }),
    ])
      .then(([rawDetail, rawHolidays]) => {
        if (controller.signal.aborted) return
        const holidayState = mapParkHolidays(rawHolidays)
        if (!isBookableDate(stored.bookingDate, holidayState)) {
          navigate(natureCampCalendarPath(parkId), { replace: true })
          return
        }
        setDetail(mapParkDetails(rawDetail, parkId))
        setHolidays(holidayState)
        setError('')
      })
      .catch((err) => {
        if (controller.signal.aborted || err?.name === 'AbortError') return
        setError(err?.message || 'Could not load this park.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })

    if (!hasParkCoords(initialPark(parkId))) {
      resolveNatureCamp(parkId, { signal: controller.signal })
        .then((found) => {
          if (!controller.signal.aborted && found) setPark(found)
        })
        .catch(() => undefined)
    }
    return () => controller.abort()
  }, [navigate, parkId, reloadKey, stored])

  function retryLoad() {
    setError('')
    setLoading(true)
    setReloadKey((key) => key + 1)
  }

  const visibleFacilities = useMemo(
    () => (detail?.facilities || []).filter((facility) => facilityAllowedOnDate(facility, bookingDate)),
    [detail, bookingDate],
  )
  const selection = useMemo(
    () => (detail ? reconcileSelection(draft, visibleFacilities) : draft),
    [detail, draft, visibleFacilities],
  )
  const total = grandTotal(selection)
  const tickets = ticketCount(selection)
  const groups = selectionGroups(selection)
  const guideError = guideSelectionError(selection, visibleFacilities)
  const parkName = detail?.parkName || park.parkName || 'Park'
  const location = hasParkCoords(detail) ? detail : park
  const timing = detail ? formatParkTiming(detail.openTime, detail.closeTime) : ''
  const todayHoliday = holidays ? isDateBlocked(isoDate(), holidays) : false

  function persist(nextSelection = selection, nextDate = bookingDate) {
    saveParkBooking({
      parkId,
      parkName,
      image: park.image || '',
      city: park.city || '',
      departmentId: park.departmentId ?? null,
      latitude: hasParkCoords(location) ? location.latitude : null,
      longitude: hasParkCoords(location) ? location.longitude : null,
      bookingDate: nextDate,
      selection: nextSelection,
      totalAmount: grandTotal(nextSelection),
      locked: false,
      completed: false,
    })
  }

  function changeLine(facility, service, variant, quantity) {
    const next = updateSelection(selection, facility, service, variant, quantity)
    setDraft(next)
    setError('')
    persist(next)
  }

  function changeDate(nextDate) {
    const allowed = (detail?.facilities || []).filter((facility) =>
      facilityAllowedOnDate(facility, nextDate),
    )
    const next = reconcileSelection(selection, allowed)
    setBookingDate(nextDate)
    setDraft(next)
    persist(next, nextDate)
    setCalendarOpen(false)
  }

  function continueToPayment() {
    if (!isBookableDate(bookingDate, holidays)) {
      setError(HOLIDAY_MESSAGE)
      return
    }
    if (guideError) {
      setError(guideError)
      return
    }
    if (!(total > 0) || tickets <= 0) {
      setError('Select at least one ticket to continue.')
      return
    }
    persist()
    navigate(natureCampPaymentPath(parkId))
  }

  return (
    <section className="nc-book">
      <ForestAppBar
        title="Book Tickets"
        onBack={() => navigate(natureCampCalendarPath(parkId))}
        right={
          bookingDate ? (
            <button
              type="button"
              className="nc-book__date"
              disabled={!holidays}
              aria-label={`Change booking date, ${formatParkDate(bookingDate)}`}
              onClick={() => setCalendarOpen(true)}
            >
              <CalendarIcon size={15} />
              {formatParkDate(bookingDate)}
            </button>
          ) : null
        }
      />
      <div className="nc-book__body">
        {loading ? (
          <p className="nc-book__status" role="status">
            Loading park tickets…
          </p>
        ) : null}
        {error ? (
          <p className="nc-book__error" role="alert">
            {error}
          </p>
        ) : null}
        {error && !detail && !loading ? (
          <button type="button" className="nc-book__retry" onClick={retryLoad}>
            Try again
          </button>
        ) : null}

        {detail ? (
          <>
            <div className="nc-book__park">
              <h2>{parkName}</h2>
              {timing ? <p>{timing}</p> : null}
            </div>

            {hasParkCoords(location) ? (
              <button type="button" className="nc-book__reach" onClick={() => openParkMap(location)}>
                <LocationPinIcon size={20} />
                <span>How to reach location</span>
                <b aria-hidden="true">↗</b>
              </button>
            ) : null}

            {todayHoliday ? <p className="nc-book__error">{HOLIDAY_MESSAGE}</p> : null}

            {visibleFacilities.length === 0 ? (
              <p className="nc-book__status">
                {detail.facilities.length
                  ? 'No tickets are available for this date.'
                  : 'No facilities are available for this park.'}
              </p>
            ) : null}

            {visibleFacilities.map((facility) => (
              <ParkFacilityCard
                key={facility.id}
                facility={facility}
                expanded={openFacility === facility.id}
                selection={selection}
                onToggle={() => setOpenFacility(openFacility === facility.id ? '' : facility.id)}
                onChange={changeLine}
              />
            ))}

            {groups.length ? (
              <ParkPriceSummary title="Selected Facilities" groups={groups} totalAmount={total} />
            ) : null}

            {detail.description ? (
              <section className="nc-book__about">
                <h3>About {parkName}</h3>
                <p>{detail.description}</p>
              </section>
            ) : null}
            <section className="nc-book__about">
              <h3>Refund &amp; Cancellation Policy</h3>
              <p>{detail.refundPolicy || REFUND_POLICY}</p>
            </section>
          </>
        ) : null}
      </div>

      <BookingFooterBar
        amount={total}
        summary={`${tickets} Ticket${tickets === 1 ? '' : 's'}`}
        ctaLabel="Continue"
        disabled={loading || !detail || !(total > 0)}
        onCta={continueToPayment}
      />

      {calendarOpen ? (
        <ParkCalendarPopup
          parkName={parkName}
          holidays={holidays}
          initialDate={bookingDate}
          onBack={() => setCalendarOpen(false)}
          onApply={changeDate}
        />
      ) : null}
    </section>
  )
}
