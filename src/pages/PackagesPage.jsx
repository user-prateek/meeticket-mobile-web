import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { getAdventureHeroImage } from '../data/forestSafari'
import { fetchGetAllPackages } from '../features/deccanwood/api/forestSafari'
import { AdventureHeader } from '../features/deccanwood/components/adventure/AdventureHeader'
import { DestinationCard } from '../features/deccanwood/components/adventure/DestinationCard'
import { ForestCalendarPanel } from '../features/deccanwood/components/ForestCalendarPanel'
import { SearchPackageSheet } from '../features/deccanwood/components/SearchPackageSheet'
import '../features/deccanwood/components/deccanwoodShared.css'
import { loadBookingState, saveBookingState } from '../features/deccanwood/lib/bookingState'
import { isoToday, resolveStayDates } from '../features/deccanwood/lib/stayPrice'
import { filterDestinations } from '../features/deccanwood/utils/filterDestinations'
import './PackagesPage.css'
import './ForestCalendarPage.css'

function shiftIsoDate(iso, days) {
  const date = new Date(`${iso}T12:00:00`)
  date.setDate(date.getDate() + days)
  return isoToday(date)
}

/**
 * Forest Safari packages listing.
 * Entry: Details on Deccan Woods & Trails → /deccanwood-view/packages?parkId=1
 * Loads active packages from GetAllPackages.
 */
export function PackagesPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const parkId = searchParams.get('parkId') || '1'
  const fromPayment = searchParams.get('from') === 'payment'
  const booking = loadBookingState()

  const [query, setQuery] = useState('')
  const [selectedDates, setSelectedDates] = useState({})
  const [searchOpen, setSearchOpen] = useState(
    () => searchParams.get('search') === '1',
  )
  const [activeDestinationId, setActiveDestinationId] = useState(
    () => searchParams.get('destinationId') || booking.destinationId || null,
  )
  const [calendarDestinationId, setCalendarDestinationId] = useState(null)
  const [destinations, setDestinations] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (searchParams.get('search') !== '1') return
    setSearchOpen(true)
    const next = new URLSearchParams(searchParams)
    next.delete('search')
    navigate(
      { pathname: '/deccanwood-view/packages', search: `?${next.toString()}` },
      { replace: true },
    )
  }, [navigate, searchParams])

  useEffect(() => {
    let ignore = false
    setLoading(true)
    setError(null)

    fetchGetAllPackages({ parkId })
      .then((rows) => {
        if (ignore) return
        setDestinations(rows)
        setLoading(false)
      })
      .catch((err) => {
        if (ignore || err?.name === 'AbortError') return
        setDestinations([])
        setError(err?.message || 'Failed to load packages')
        setLoading(false)
      })

    return () => {
      ignore = true
    }
  }, [parkId])

  const visible = useMemo(
    () => filterDestinations(destinations, { query }),
    [destinations, query],
  )

  const heroImage = useMemo(() => getAdventureHeroImage(), [])
  const calendarDestination =
    destinations.find((row) => row.id === calendarDestinationId) || null
  const calendarDates = resolveStayDates(loadBookingState().checkIn, loadBookingState().checkOut)

  function goBack() {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      navigate(-1)
      return
    }
    navigate('/deccanwood-view')
  }

  function isSamePackage(destination, latest) {
    const nextId = String(destination?.packageId || destination?.id || '')
    const currentId = String(latest?.packageId || latest?.destinationId || '')
    return Boolean(nextId) && nextId === currentId && String(destination?.id) === String(latest?.destinationId || '')
  }

  function clearedPackagePricing() {
    return {
      cottageId: null,
      cottageName: null,
      roomId: null,
      roomName: null,
      cart: null,
      amount: null,
      discountAmount: 0,
    }
  }

  function selectDate(destinationId, slot) {
    setSelectedDates((current) => ({
      ...current,
      [destinationId]: slot.id,
    }))
    const destination = destinations.find((row) => row.id === destinationId)
    if (!destination) return
    const latest = loadBookingState()
    const samePackage = isSamePackage(destination, latest)
    const stayNights =
      latest.checkIn && latest.checkOut && latest.checkOut > latest.checkIn
        ? Math.max(
            1,
            Math.round(
              (new Date(`${latest.checkOut}T12:00:00`) - new Date(`${latest.checkIn}T12:00:00`)) /
                86400000,
            ),
          )
        : 1
    const nextCheckIn = slot.date
    const nextCheckOut = fromPayment ? shiftIsoDate(nextCheckIn, stayNights) : slot.date
    const primaryPackage = (destination.packages || [])[0] || null

    saveBookingState({
      parkId,
      destinationId,
      destinationName: destination.name,
      description: destination.description || null,
      guidelines: destination.guidelines || null,
      termsConditions: destination.termsConditions || null,
      checkInTime: destination.checkInTime || latest.checkInTime || null,
      checkOutTime: destination.checkOutTime || latest.checkOutTime || null,
      location: destination.location,
      image: destination.image,
      dateId: slot.id,
      date: nextCheckIn,
      checkIn: nextCheckIn,
      checkOut: nextCheckOut,
      price: samePackage ? latest.price ?? slot.price : slot.price ?? primaryPackage?.basePrice ?? null,
      cottagePrice: samePackage
        ? latest.cottagePrice ?? slot.price
        : slot.price ?? primaryPackage?.basePrice ?? null,
      packageId: destination.packageId || destination.id,
      packageName: destination.name || primaryPackage?.name || null,
      ...(samePackage ? {} : clearedPackagePricing()),
    })

    if (fromPayment && !samePackage) {
      navigate('/deccanwood-view/payment')
    }
  }

  function upcomingAvailability(destination) {
    const today = isoToday()
    return (destination?.availability || []).filter((row) => String(row.date || '') >= today)
  }

  /** Package click: select only — do not navigate (except return from payment edit). */
  function selectPackage(destination, selectedDateId, { returnToPayment = fromPayment } = {}) {
    const availability = upcomingAvailability(destination)
    const dateId = selectedDateId || selectedDates[destination.id] || availability[0]?.id || null
    const dateSlot = availability.find((row) => row.id === dateId) || availability[0] || null
    const primaryPackage = (destination.packages || [])[0] || null
    const latest = loadBookingState()
    const samePackage = isSamePackage(destination, latest)

    setActiveDestinationId(destination.id)
    setSearchOpen(false)

    saveBookingState({
      parkId,
      destinationId: destination.id,
      destinationName: destination.name,
      description: destination.description || null,
      guidelines: destination.guidelines || null,
      termsConditions: destination.termsConditions || null,
      checkInTime: destination.checkInTime || null,
      checkOutTime: destination.checkOutTime || null,
      location: destination.location,
      image: destination.image,
      rating: destination.rating ?? 4.6,
      reviewCount: destination.reviewCount ?? 320,
      dateId: dateSlot?.id || null,
      date: dateSlot?.date || null,
      checkIn: latest.checkIn || dateSlot?.date || null,
      checkOut: latest.checkOut || dateSlot?.date || null,
      price: samePackage
        ? latest.price ?? dateSlot?.price ?? null
        : dateSlot?.price ?? primaryPackage?.basePrice ?? null,
      cottagePrice: samePackage
        ? latest.cottagePrice ?? dateSlot?.price ?? primaryPackage?.basePrice ?? null
        : dateSlot?.price ?? primaryPackage?.basePrice ?? null,
      packageId: destination.packageId || destination.id,
      packageName: destination.name || primaryPackage?.name || null,
      cottageId: samePackage ? latest.cottageId : null,
      cottageName: samePackage ? latest.cottageName : null,
      roomId: samePackage ? latest.roomId : null,
      roomName: samePackage ? latest.roomName : null,
      cart: samePackage ? latest.cart : null,
      amount: samePackage ? latest.amount : null,
      discountAmount: samePackage ? latest.discountAmount : 0,
    })

    if (returnToPayment) {
      navigate('/deccanwood-view/payment')
    }
  }

  /** Open calendar as popup (not inline). */
  function openCalendar(destination) {
    if (!destination) return
    selectPackage(destination, selectedDates[destination.id], { returnToPayment: false })
    setCalendarDestinationId(destination.id)
  }

  function closeCalendar() {
    setCalendarDestinationId(null)
  }

  function applyCalendarDates({ checkIn, checkOut, nights, price }) {
    const destination = calendarDestination
    if (!destination) return
    const primaryPackage = (destination.packages || [])[0] || null
    const dateSlot =
      (destination.availability || []).find((row) => row.date === checkIn) || null

    const latest = loadBookingState()
    const samePackage = isSamePackage(destination, latest)

    saveBookingState({
      parkId,
      destinationId: destination.id,
      destinationName: destination.name,
      description: destination.description || null,
      guidelines: destination.guidelines || null,
      termsConditions: destination.termsConditions || null,
      checkInTime: destination.checkInTime || null,
      checkOutTime: destination.checkOutTime || null,
      location: destination.location,
      image: destination.image,
      checkIn,
      checkOut,
      nights,
      date: checkIn,
      dateId: dateSlot?.id || null,
      price: price ?? dateSlot?.price ?? primaryPackage?.basePrice ?? null,
      cottagePrice: price ?? dateSlot?.price ?? primaryPackage?.basePrice ?? null,
      packageId: destination.packageId || destination.id,
      packageName: destination.name || primaryPackage?.name || null,
      ...(samePackage ? {} : clearedPackagePricing()),
    })

    setCalendarDestinationId(null)
    if (fromPayment) {
      navigate('/deccanwood-view/payment')
      return
    }
    navigate(`/deccanwood-view/package/${encodeURIComponent(destination.id)}`)
  }

  function handleSheetSearch({ query: nextQuery, destinationId }) {
    setQuery(nextQuery || '')
    if (destinationId) setActiveDestinationId(destinationId)
  }

  let listContent
  if (loading) {
    listContent = <p className="dw-adv__empty">Loading packages…</p>
  } else if (error) {
    listContent = <p className="dw-adv__empty">{error}</p>
  } else if (visible.length > 0) {
    listContent = visible.map((destination) => {
      const upcoming = upcomingAvailability(destination)
      const bookedDateId =
        String(booking.destinationId) === String(destination.id)
          ? upcoming.find((row) => row.date === booking.checkIn)?.id
          : null
      const selectedDateId =
        selectedDates[destination.id] || bookedDateId || upcoming[0]?.id || null

      return (
        <DestinationCard
          key={destination.id}
          destination={destination}
          selected={activeDestinationId === destination.id}
          selectedDateId={selectedDateId}
          onSelectDate={selectDate}
          onSelect={selectPackage}
          onOpenCalendar={openCalendar}
        />
      )
    })
  } else {
    listContent = <p className="dw-adv__empty">No destinations match your search.</p>
  }

  return (
    <section className="dw-adv">
      <div className="dw-adv__scroll">
        <AdventureHeader
          heroImage={heroImage}
          query={query}
          onQueryChange={setQuery}
          onSearchActivate={() => setSearchOpen(true)}
          onFilterClick={() => setSearchOpen(true)}
          onBack={goBack}
        />

        <SearchPackageSheet
          open={searchOpen}
          onClose={() => setSearchOpen(false)}
          destinations={destinations}
          initialQuery={query}
          parkId={parkId}
          onSearch={handleSheetSearch}
        />

        <div className={`dw-adv__body${searchOpen ? ' is-search-open' : ''}`}>
          <div className="dw-adv__list">{listContent}</div>
        </div>
      </div>

      {calendarDestination ? (
        <div className="dw-cal-popup" role="dialog" aria-modal="true" aria-label="Select dates">
          <button
            type="button"
            className="dw-cal-popup__backdrop"
            aria-label="Close calendar"
            onClick={closeCalendar}
          />
          <div className="dw-cal-popup__panel">
            <ForestCalendarPanel
              key={calendarDestination.id}
              popup
              title="Starting Date"
              initialCheckIn={calendarDates.checkIn}
              initialCheckOut={calendarDates.checkOut}
              monthCount={6}
              startFrom={new Date(`${calendarDates.checkIn}T12:00:00`)}
              priceByDate={null}
              onBack={closeCalendar}
              onApply={applyCalendarDates}
            />
          </div>
        </div>
      ) : null}
    </section>
  )
}
