import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import packageNameIcon from '../../../assets/deccanwood/package-name-icon.png'
import { CalendarIcon } from './icons'
import { CountStepper } from './CountStepper'
import { formatForestDate, loadBookingState, saveBookingState } from '../lib/bookingState'
import { resolveStayDates } from '../lib/stayPrice'

function datesFromBooking(state) {
  return resolveStayDates(state?.checkIn, state?.checkOut)
}

function PersonIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="8" r="3.2" stroke="currentColor" strokeWidth="1.7" />
      <path
        d="M5.5 19.2c1.6-3 4-4.5 6.5-4.5s4.9 1.5 6.5 4.5"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  )
}

function HomeIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1v-9.5Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/**
 * Inline search panel (not a modal). Expands below the hero search bar
 * and pushes packages further down on the same page.
 */
export function SearchPackageSheet({
  open,
  onClose,
  destinations = [],
  initialQuery = '',
  onSearch,
  parkId = '1',
}) {
  const navigate = useNavigate()
  const booking = loadBookingState()
  const initialDates = datesFromBooking(booking)
  const [packageQuery, setPackageQuery] = useState(initialQuery || booking.destinationName || '')
  const [selectedId, setSelectedId] = useState(booking.destinationId || null)
  const [listOpen, setListOpen] = useState(false)
  const [checkIn, setCheckIn] = useState(initialDates.checkIn)
  const [checkOut, setCheckOut] = useState(initialDates.checkOut)
  const [guests, setGuests] = useState(booking.guests || 1)
  const [cottages, setCottages] = useState(booking.cottages || 1)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    const latest = loadBookingState()
    setPackageQuery(initialQuery || latest.destinationName || '')
    setSelectedId(latest.destinationId || null)
    const dates = datesFromBooking(latest)
    setCheckIn(dates.checkIn)
    setCheckOut(dates.checkOut)
    setGuests(latest.guests || 1)
    setCottages(latest.cottages || 1)
    setListOpen(false)
    setError('')
  }, [open, initialQuery])

  const matches = useMemo(() => {
    const q = String(packageQuery || '')
      .trim()
      .toLowerCase()
    if (!q) return destinations
    return destinations.filter((item) =>
      String(item.name || '')
        .toLowerCase()
        .includes(q),
    )
  }, [destinations, packageQuery])

  if (!open) return null

  function openCalendar(field) {
    saveBookingState({
      checkIn,
      checkOut,
      guests,
      cottages,
      destinationName: packageQuery || null,
      destinationId: selectedId,
      parkId: parkId || booking.parkId || '1',
    })
    const params = new URLSearchParams({
      field: field || 'checkIn',
      from: 'search',
      parkId: String(parkId || booking.parkId || '1'),
    })
    if (selectedId) {
      params.set('destinationId', selectedId)
      params.set('next', 'detail')
    }
    navigate(`/deccanwood-view/calendar?${params.toString()}`)
  }

  function selectPackage(destination) {
    setSelectedId(destination.id)
    setPackageQuery(destination.name)
    setListOpen(false)
    setError('')
  }

  function clearPackage(event) {
    event.preventDefault()
    event.stopPropagation()
    setSelectedId(null)
    setPackageQuery('')
    setListOpen(true)
    setError('')
  }

  function handleSearch() {
    const name = String(packageQuery || '').trim()
    if (!name || !checkIn || !checkOut || !guests || !cottages) {
      setError('Please fill Package Name, dates, guests and cottages.')
      return
    }

    const match =
      destinations.find((item) => item.id === selectedId) ||
      destinations.find((item) => String(item.name || '').toLowerCase() === name.toLowerCase()) ||
      destinations.find((item) =>
        String(item.name || '')
          .toLowerCase()
          .includes(name.toLowerCase()),
      ) ||
      null

    if (!match?.id) {
      setError('No matching package found.')
      setListOpen(true)
      return
    }

    const primaryPackage = (match.packages || [])[0] || null
    const availability = match.availability || []
    const dateSlot =
      availability.find((row) => row.date === checkIn) || availability[0] || null

    const latest = loadBookingState()
    const samePackage =
      String(match.packageId || match.id) === String(latest.packageId || latest.destinationId || '') &&
      String(match.id) === String(latest.destinationId || '')

    saveBookingState({
      checkIn,
      checkOut,
      guests,
      cottages,
      destinationId: match.id,
      destinationName: match.name,
      description: match.description || null,
      guidelines: match.guidelines || null,
      termsConditions: match.termsConditions || null,
      checkInTime: match.checkInTime || null,
      checkOutTime: match.checkOutTime || null,
      location: match.location,
      image: match.image,
      parkId: match.parkId || parkId,
      dateId: dateSlot?.id || null,
      date: checkIn,
      price: dateSlot?.price ?? primaryPackage?.basePrice ?? null,
      cottagePrice: dateSlot?.price ?? primaryPackage?.basePrice ?? null,
      packageId: match.packageId || match.id,
      packageName: match.name || primaryPackage?.name || null,
      ...(samePackage
        ? {}
        : {
            cottageId: null,
            cottageName: null,
            roomId: null,
            roomName: null,
            cart: null,
            amount: null,
            discountAmount: 0,
          }),
    })

    onSearch?.({
      query: match.name,
      checkIn,
      checkOut,
      guests,
      cottages,
      destinationId: match.id,
    })

    navigate(`/deccanwood-view/package/${encodeURIComponent(match.id)}`)
  }

  return (
    <section className="dw-search-sheet" aria-label="Search packages">
      <div className="dw-search-sheet__card">
        <div className="dw-search-sheet__toolbar">
          <p className="dw-search-sheet__toolbar-title">Search Destination</p>
          <button
            type="button"
            className="dw-search-sheet__close"
            aria-label="Close search module"
            onClick={onClose}
          >
            ×
          </button>
        </div>

        <div className="dw-search-sheet__pkg">
          <label className="dw-search-sheet__field">
            <span className="dw-search-sheet__field-icon">
              <img
                src={packageNameIcon}
                alt=""
                className="dw-search-sheet__pkg-icon"
                draggable={false}
              />
            </span>
            <span className="dw-search-sheet__field-body">
              <span className="dw-search-sheet__label">Package Name</span>
              <input
                type="text"
                value={packageQuery}
                onChange={(event) => {
                  setPackageQuery(event.target.value)
                  setSelectedId(null)
                  setListOpen(true)
                  setError('')
                }}
                onFocus={() => setListOpen(true)}
                placeholder="Select or type a package"
                aria-label="Package Name"
                autoComplete="off"
              />
            </span>
            {packageQuery || selectedId ? (
              <button
                type="button"
                className="dw-search-sheet__clear"
                aria-label="Remove selected package"
                onClick={clearPackage}
              >
                ×
              </button>
            ) : null}
          </label>

          {listOpen ? (
            <div className="dw-search-sheet__results" role="listbox" aria-label="Matching packages">
              {matches.length > 0 ? (
                matches.map((destination) => (
                  <button
                    key={destination.id}
                    type="button"
                    role="option"
                    aria-selected={selectedId === destination.id}
                    className={`dw-search-sheet__result${selectedId === destination.id ? ' is-selected' : ''}`}
                    onClick={() => selectPackage(destination)}
                  >
                    {destination.image ? (
                      <img src={destination.image} alt="" className="dw-search-sheet__result-img" draggable={false} />
                    ) : null}
                    <span className="dw-search-sheet__result-copy">
                      <strong>{destination.name}</strong>
                      <small>
                        {destination.location?.area ||
                          destination.location?.label ||
                          destination.location?.district ||
                          ''}
                      </small>
                    </span>
                  </button>
                ))
              ) : (
                <p className="dw-search-sheet__results-empty">No packages match your search.</p>
              )}
            </div>
          ) : null}
        </div>

        <div className="dw-search-sheet__grid">
          <button type="button" className="dw-search-sheet__field is-button" onClick={() => openCalendar('checkIn')}>
            <span className="dw-search-sheet__field-icon">
              <CalendarIcon size={18} />
            </span>
            <span className="dw-search-sheet__field-body">
              <span className="dw-search-sheet__label">Starting Date</span>
              <strong>{formatForestDate(checkIn)}</strong>
            </span>
          </button>
          <button type="button" className="dw-search-sheet__field is-button" onClick={() => openCalendar('checkOut')}>
            <span className="dw-search-sheet__field-icon">
              <CalendarIcon size={18} />
            </span>
            <span className="dw-search-sheet__field-body">
              <span className="dw-search-sheet__label">End Date</span>
              <strong>{formatForestDate(checkOut)}</strong>
            </span>
          </button>
        </div>

        <div className="dw-search-sheet__steppers">
          <CountStepper
            icon={<PersonIcon />}
            title="Guests"
            subtitle="Adults and children"
            value={guests}
            min={1}
            max={12}
            onChange={setGuests}
          />
          <CountStepper
            icon={<HomeIcon />}
            title="Cottages"
            subtitle="Rooms / cabins"
            value={cottages}
            min={1}
            max={5}
            onChange={setCottages}
          />
        </div>

        {error ? <p className="dw-search-sheet__error">{error}</p> : null}

        <button type="button" className="dw-search-sheet__submit" onClick={handleSearch}>
          Search Packages
        </button>
      </div>
    </section>
  )
}
