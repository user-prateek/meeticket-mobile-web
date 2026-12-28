import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { BackIcon, ChevronIcon } from '../components/icons'
import {
  addToCart,
  deleteAllCartItems,
  fetchCart,
  fetchRoomCalendar,
  fetchRoomsForGuestTiers,
} from '../features/deccanwood/api/booking'
import { fetchPackageDetailPage } from '../features/deccanwood/api/forestSafari'
import {
  CottageInfoIcon,
  PolicyIcon,
  TermsIcon,
} from '../features/deccanwood/components/AmenityIcons'
import { PackageImageSlider } from '../features/deccanwood/components/adventure/PackageImageSlider'
import { BookingFooterBar } from '../features/deccanwood/components/BookingFooterBar'
import { CountStepper } from '../features/deccanwood/components/CountStepper'
import { LocationPinIcon } from '../features/deccanwood/components/icons'
import '../features/deccanwood/components/deccanwoodShared.css'
import { loadBookingState, saveBookingState } from '../features/deccanwood/lib/bookingState'
import {
  calculateStayPrice,
  cartHasOtherPackage,
  cartMatchesSelection,
  combineDateTime,
  isoToday,
  minimumAmountPerDay,
  nextDay,
  resolveStayDates,
  staySummary,
} from '../features/deccanwood/lib/stayPrice'
import './ForestPackageDetailPage.css'
import './PackagesPage.css'

const TABS = [
  { id: 'overview', label: 'OVERVIEW' },
  { id: 'cottages', label: 'COTTAGES' },
  { id: 'map', label: 'MAP' },
]

function ShareIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="18" cy="5" r="2.5" stroke="currentColor" strokeWidth="1.7" />
      <circle cx="6" cy="12" r="2.5" stroke="currentColor" strokeWidth="1.7" />
      <circle cx="18" cy="19" r="2.5" stroke="currentColor" strokeWidth="1.7" />
      <path d="M8.3 13.2 15.6 17.4M15.7 6.7 8.4 10.8" stroke="currentColor" strokeWidth="1.7" />
    </svg>
  )
}

function formatRupee(value) {
  const n = Number(value)
  if (!Number.isFinite(n)) return '—'
  return `₹${Math.round(n)}`
}

function initialDates(booking) {
  const dates = resolveStayDates(booking.checkIn, booking.checkOut)
  return { from: dates.checkIn, to: dates.checkOut }
}

export function ForestPackageDetailPage() {
  const { destinationId } = useParams()
  const navigate = useNavigate()
  const [booking] = useState(() => loadBookingState())
  const packageId = String(destinationId || booking.packageId || '').trim()
  const dates = initialDates(booking)

  const [detail, setDetail] = useState(null)
  const [cottages, setCottages] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [tab, setTab] = useState('overview')
  const [step, setStep] = useState('details')
  const [cottage, setCottage] = useState(null)
  const [openAccordion, setOpenAccordion] = useState(null)
  const [heroIndex, setHeroIndex] = useState(0)
  const [heroTotal, setHeroTotal] = useState(0)
  const [checkIn, setCheckIn] = useState(dates.from)
  const [checkOut, setCheckOut] = useState(dates.to)
  const [guests, setGuests] = useState(booking.noOfPersons || booking.guests || 1)
  const [roomCount, setRoomCount] = useState(booking.roomCount || booking.cottages || 1)
  const [calendarDays, setCalendarDays] = useState([])
  const [tierRoom, setTierRoom] = useState(null)
  const [cart, setCart] = useState(booking.cart)
  const [cottageLoading, setCottageLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState('')

  const checkInTime = detail?.itinerary?.checkInTime || booking.checkInTime || ''
  const checkOutTime = detail?.itinerary?.checkOutTime || booking.checkOutTime || ''

  useEffect(() => {
    if (!packageId) {
      setLoading(false)
      setError('Package not found.')
      return undefined
    }
    let ignore = false
    setLoading(true)
    setError(null)
    const stay = initialDates(loadBookingState())
    fetchPackageDetailPage({
      packageId,
      checkIn: stay.from,
      checkOut: stay.to,
      fromTime: loadBookingState().checkInTime,
      toTime: loadBookingState().checkOutTime,
    })
      .then((payload) => {
        if (ignore) return
        setDetail(payload)
        setCottages(payload.cottages || [])
        setLoading(false)
      })
      .catch((err) => {
        if (ignore) return
        setError(err?.message || 'Failed to load package details')
        setLoading(false)
      })
    return () => {
      ignore = true
    }
  }, [packageId])

  function openCottage(room) {
    const from = checkIn
    const to = checkOut > checkIn ? checkOut : nextDay(checkIn)
    setCottage(room)
    setCheckIn(from)
    setCheckOut(to)
    setStep('cottage')
    setFormError('')
    saveBookingState({
      destinationId: String(detail?.packageId || packageId),
      destinationName: detail?.name || booking.destinationName,
      packageId: detail?.packageId || packageId,
      packageName: detail?.name || booking.packageName,
      roomId: room.roomId,
      roomName: room.name,
      checkIn: from,
      checkOut: to,
      checkInTime,
      checkOutTime,
      noOfPersons: guests,
      roomCount,
    })
  }

  useEffect(() => {
    if (step !== 'cottage' || !cottage || !packageId) return undefined
    let ignore = false
    setCottageLoading(true)
    setFormError('')
    Promise.all([
      fetchRoomCalendar(packageId, cottage.roomId),
      fetchRoomsForGuestTiers(packageId),
      fetchCart(),
    ])
      .then(([days, rooms, nextCart]) => {
        if (ignore) return
        setCalendarDays(days)
        setTierRoom(rooms.find((row) => String(row.roomId) === String(cottage.roomId)) || cottage)
        setCart(nextCart)
        saveBookingState({ cart: nextCart })
        setCottageLoading(false)
      })
      .catch((err) => {
        if (ignore) return
        setFormError(err?.message || 'Could not load this cottage')
        setCottageLoading(false)
      })
    return () => {
      ignore = true
    }
  }, [step, cottage, packageId])

  const tiers = tierRoom?.pricingDetails?.length
    ? tierRoom.pricingDetails
    : cottage?.pricingDetails || []
  const pricingTier =
    tiers.find((row) => Number(row.numberOfPersonsAllowed) === Number(guests)) || tiers[0] || null
  const priceCalendar = calendarDays.length ? calendarDays : cottage?.calendar || []
  const price = useMemo(() => {
    if (!cottage) return null
    return calculateStayPrice({
      checkIn,
      checkOut,
      roomCount,
      pricingTier,
      calendar: priceCalendar,
      tariffPerDay: cottage.tariffPerDay || cottage.pricePerNight,
      roomLimit: tierRoom?.roomLimit || cottage.roomLimit,
      hasDiscount: cottage.hasDiscount,
      discountType: cottage.discountType,
      discountValue: cottage.discountValue,
      cartLines: cart?.lines || [],
      packageId,
      roomId: cottage.roomId,
    })
  }, [
    cottage,
    checkIn,
    checkOut,
    roomCount,
    pricingTier,
    priceCalendar,
    tierRoom,
    cart,
    packageId,
  ])

  const fromPrice = minimumAmountPerDay(cottages)
  const overviewText = booking.description || ''
  const guidelines = booking.guidelines || ''
  const termsText = booking.termsConditions || detail?.termsConditions || ''
  const otherPackage = cartHasOtherPackage(cart?.lines, packageId)
  function goBack() {
    if (step === 'cottage') {
      setStep('details')
      setTab('cottages')
      setFormError('')
      return
    }
    if (typeof window !== 'undefined' && window.history.length > 1) {
      navigate(-1)
      return
    }
    navigate(`/deccanwood-view/packages?parkId=${encodeURIComponent(booking.parkId || '1')}`)
  }

  function toggleAccordion(id) {
    setOpenAccordion((current) => (current === id ? null : id))
  }

  function openDirections() {
    const lat = detail?.location?.lat
    const lng = detail?.location?.lng
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return
    window.open(`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`, '_blank')
  }

  async function clearCart() {
    setBusy(true)
    setFormError('')
    try {
      await deleteAllCartItems()
      const nextCart = await fetchCart()
      setCart(nextCart)
      saveBookingState({ cart: nextCart })
    } catch (err) {
      setFormError(err?.message || 'Could not clear the cart')
    } finally {
      setBusy(false)
    }
  }

  async function proceedToBook() {
    if (!cottage || !price) return
    if (otherPackage) {
      setFormError('Another package is already in the cart. Finish that booking or clear the cart.')
      return
    }
    if (!price.nightDates.length) {
      setFormError('Choose a check-out date after check-in.')
      return
    }
    if (price.maxCottages < 1 || roomCount > price.maxCottages) {
      setFormError('Not enough cottages are free for these nights.')
      return
    }
    setBusy(true)
    setFormError('')
    try {
      const guestsCount = Number(pricingTier?.numberOfPersonsAllowed) || guests
      const existing = await fetchCart()
      if (existing.lines?.length) await deleteAllCartItems()
      await addToCart({
        packageId: detail?.packageId || packageId,
        roomId: cottage.roomId,
        roomFromDate: combineDateTime(checkIn, checkInTime),
        roomToDate: combineDateTime(checkOut, checkOutTime),
        roomCount,
        discountAmount: price.discount,
        amount: price.payable,
        noOfPersons: guestsCount,
      })
      const nextCart = await fetchCart()
      const selection = {
        packageId: detail?.packageId || packageId,
        roomId: cottage.roomId,
        checkIn,
        checkOut,
        guests: guestsCount,
        cottages: roomCount,
      }
      const cartAmount = cartMatchesSelection(nextCart, selection) ? Number(nextCart.grandTotal) : 0
      const amount = cartAmount > 0 ? cartAmount : price.payable
      setCart(nextCart)
      saveBookingState({
        packageId: detail?.packageId || packageId,
        packageName: detail?.name || booking.packageName,
        destinationName: detail?.name || booking.destinationName,
        image: detail?.image || cottage.image,
        location: detail?.location || booking.location,
        roomId: cottage.roomId,
        roomName: cottage.name,
        checkIn,
        checkOut,
        checkInTime,
        checkOutTime,
        noOfPersons: guestsCount,
        roomCount,
        discountAmount: cartAmount > 0 ? nextCart.discountAmount : price.discount,
        amount,
        cart: nextCart,
        cottagePrice: price.pricePerNight,
      })
      navigate('/deccanwood-view/contact')
    } catch (err) {
      setFormError(err?.message || 'Could not add this cottage to the cart')
    } finally {
      setBusy(false)
    }
  }

  if (loading) {
    return (
      <section className="dw-pkg">
        <p className="dw-pkg__empty">Loading package…</p>
      </section>
    )
  }

  if (error || !detail) {
    return (
      <section className="dw-pkg">
        <p className="dw-pkg__empty">{error || 'Package not found.'}</p>
        <button type="button" onClick={() => navigate('/deccanwood-view/packages')}>
          Back to packages
        </button>
      </section>
    )
  }

  const locationLabel =
    detail.location?.area || detail.location?.label || detail.location?.district || ''
  const hasMap =
    Number.isFinite(detail.location?.lat) && Number.isFinite(detail.location?.lng)
  const footerAmount = step === 'cottage' ? price?.payable || 0 : fromPrice || 0
  const footerSummary =
    step === 'cottage' && price
      ? `${staySummary(price.nights, roomCount, Number(pricingTier?.numberOfPersonsAllowed) || guests)} · ${formatRupee(price.pricePerNight)} / night · ${formatRupee(price.payable)}`
      : fromPrice != null
        ? `From ${formatRupee(fromPrice)}`
        : ''

  return (
    <section className="dw-pkg">
      <div className="dw-pkg__hero">
        <PackageImageSlider
          className="dw-pkg__hero-slider"
          images={cottage?.images?.length ? cottage.images : detail.images}
          showDots={(cottage?.images?.length || detail.images?.length || 0) > 1}
          onIndexChange={(index, total) => {
            setHeroIndex(index)
            setHeroTotal(total)
          }}
        />
        <button type="button" className="dw-pkg__round dw-pkg__back" onClick={goBack} aria-label="Back">
          <BackIcon size={20} />
        </button>
        <div className="dw-pkg__hero-actions">
          <button type="button" className="dw-pkg__round" aria-label="Share">
            <ShareIcon />
          </button>
        </div>
        {heroTotal > 0 ? (
          <span className="dw-pkg__counter">
            {heroIndex + 1}/{heroTotal}
          </span>
        ) : null}
      </div>

      <div className="dw-pkg__sheet">
        <h1 className="dw-pkg__title">{step === 'cottage' ? cottage?.name : detail.name}</h1>
        {locationLabel && step !== 'cottage' ? (
          <div className="dw-pkg__meta">
            <span className="dw-pkg__place">
              <LocationPinIcon size={14} />
              <span>{locationLabel}</span>
            </span>
          </div>
        ) : null}

        {step === 'details' ? (
          <div className="dw-pkg__tabs" role="tablist">
            {TABS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                className={`dw-pkg__tab${tab === item.id ? ' is-active' : ''}`}
                onClick={() => setTab(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
        ) : null}

        {step === 'details' && tab === 'overview' ? (
          <div className="dw-pkg__panel">
            {overviewText ? <p className="dw-pkg__desc">{overviewText}</p> : null}
            {checkInTime || checkOutTime ? (
              <p className="dw-pkg__desc">
                Check-in {checkInTime || '—'}. Check-out {checkOutTime || '—'}.
              </p>
            ) : null}
            {fromPrice != null ? <p className="dw-pkg__desc">From {formatRupee(fromPrice)}</p> : null}
            {(detail.highlights || []).map((item) => (
              <p key={item.title} className="dw-pkg__desc">
                <strong>{item.title}</strong>
                {item.desc ? ` — ${item.desc}` : ''}
              </p>
            ))}
            {(detail.notes || []).map((note) => (
              <p key={note} className="dw-pkg__desc">
                {note}
              </p>
            ))}
            {(detail.discounts || []).map((item) => (
              <p key={item.label} className="dw-pkg__desc">
                {item.label}: {item.value}
              </p>
            ))}

            <div className="dw-pkg__accordions">
              <div className={`dw-pkg__accordion-item${openAccordion === 'guide' ? ' is-open' : ''}`}>
                <button
                  type="button"
                  className="dw-pkg__accordion"
                  aria-expanded={openAccordion === 'guide'}
                  onClick={() => toggleAccordion('guide')}
                >
                  <span className="dw-pkg__accordion-lead">
                    <CottageInfoIcon />
                    Guidelines
                  </span>
                  <ChevronIcon
                    size={16}
                    style={{ transform: openAccordion === 'guide' ? 'rotate(-90deg)' : 'rotate(90deg)' }}
                  />
                </button>
                {openAccordion === 'guide' ? (
                  <div className="dw-pkg__accordion-body">
                    <p className="dw-pkg__policy-text">{guidelines || 'No guidelines provided.'}</p>
                  </div>
                ) : null}
              </div>
              <div className={`dw-pkg__accordion-item${openAccordion === 'cancel' ? ' is-open' : ''}`}>
                <button
                  type="button"
                  className="dw-pkg__accordion"
                  aria-expanded={openAccordion === 'cancel'}
                  onClick={() => toggleAccordion('cancel')}
                >
                  <span className="dw-pkg__accordion-lead">
                    <PolicyIcon />
                    Cancellation Policy
                  </span>
                  <ChevronIcon
                    size={16}
                    style={{ transform: openAccordion === 'cancel' ? 'rotate(-90deg)' : 'rotate(90deg)' }}
                  />
                </button>
                {openAccordion === 'cancel' ? (
                  <div className="dw-pkg__accordion-body">
                    <p className="dw-pkg__policy-text">
                      {detail.cancellationPolicy || 'No cancellation policy provided.'}
                    </p>
                  </div>
                ) : null}
              </div>
              <div className={`dw-pkg__accordion-item${openAccordion === 'terms' ? ' is-open' : ''}`}>
                <button
                  type="button"
                  className="dw-pkg__accordion"
                  aria-expanded={openAccordion === 'terms'}
                  onClick={() => toggleAccordion('terms')}
                >
                  <span className="dw-pkg__accordion-lead">
                    <TermsIcon />
                    Terms &amp; Conditions
                  </span>
                  <ChevronIcon
                    size={16}
                    style={{ transform: openAccordion === 'terms' ? 'rotate(-90deg)' : 'rotate(90deg)' }}
                  />
                </button>
                {openAccordion === 'terms' ? (
                  <div className="dw-pkg__accordion-body">
                    <p className="dw-pkg__policy-text">{termsText || 'No terms provided.'}</p>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}

        {step === 'details' && tab === 'cottages' ? (
          <div className="dw-pkg__panel dw-pkg__cottages">
            {formError ? <p className="dw-pkg__form-error">{formError}</p> : null}
            {cottages.length > 0
              ? cottages.map((room) => (
                  <button
                    key={room.id}
                    type="button"
                    className="dw-pkg__cottage"
                    onClick={() => openCottage(room)}
                  >
                    {room.image ? (
                      <img src={room.image} alt="" draggable={false} />
                    ) : (
                      <div className="dw-pkg__cottage-placeholder" aria-hidden="true" />
                    )}
                    <div className="dw-pkg__cottage-body">
                      <strong>{room.name}</strong>
                      <span>{room.guestsLabel}</span>
                      <span>{room.specs}</span>
                      <em>
                        {room.fromPrice != null ? `From ${formatRupee(room.fromPrice)}` : `${formatRupee(room.pricePerNight)} / night`}
                      </em>
                    </div>
                    <span className="dw-pkg__cottage-go" aria-hidden="true">
                      ›
                    </span>
                  </button>
                ))
              : <p className="dw-pkg__empty">No cottages available for these dates.</p>}
          </div>
        ) : null}

        {step === 'details' && tab === 'map' ? (
          <div className="dw-pkg__panel">
            <div className="dw-pkg__map">
              {hasMap ? (
                <>
                  <div className="dw-pkg__map-art" aria-hidden="true">
                    <span className="dw-pkg__pin" style={{ left: '50%', top: '46%', background: '#e11d48' }} />
                    <div className="dw-pkg__map-tip">{detail.name}</div>
                  </div>
                  <p className="dw-pkg__map-coords">
                    {detail.location.lat.toFixed(5)}, {detail.location.lng.toFixed(5)}
                  </p>
                  <button type="button" className="dw-pkg__directions" onClick={openDirections}>
                    Get Directions
                  </button>
                </>
              ) : (
                <p className="dw-pkg__empty">Location not available for this package.</p>
              )}
            </div>
          </div>
        ) : null}

        {step === 'cottage' ? (
          <div className="dw-pkg__panel dw-pkg__cottage-step">
            {cottageLoading ? <p className="dw-pkg__empty">Loading cottage…</p> : null}
            {cottage?.overview ? <p className="dw-pkg__desc">{cottage.overview}</p> : null}
            <label className="dw-pkg__field">
              Guests
              <select
                value={Number(pricingTier?.numberOfPersonsAllowed) || guests}
                onChange={(event) => setGuests(Number(event.target.value))}
              >
                {(tiers.length ? tiers : [{ numberOfPersonsAllowed: guests }]).map((row) => (
                  <option key={row.id || row.numberOfPersonsAllowed} value={row.numberOfPersonsAllowed}>
                    {row.numberOfPersonsAllowed} Adult{Number(row.numberOfPersonsAllowed) === 1 ? '' : 's'}
                    {row.amountPerDay != null ? ` · ${formatRupee(row.amountPerDay)}` : ''}
                  </option>
                ))}
              </select>
            </label>
            <CountStepper
              title="Cottages"
              value={roomCount}
              min={1}
              max={Math.max(1, price?.maxCottages || 1)}
              onChange={setRoomCount}
            />
            <label className="dw-pkg__field">
              Check-in
              <input
                type="date"
                value={checkIn}
                min={isoToday()}
                onChange={(event) => {
                  const next = event.target.value
                  setCheckIn(next)
                  if (checkOut <= next) setCheckOut(nextDay(next))
                }}
              />
            </label>
            <label className="dw-pkg__field">
              Check-out
              <input
                type="date"
                value={checkOut}
                min={nextDay(checkIn)}
                onChange={(event) => setCheckOut(event.target.value)}
              />
            </label>
            {otherPackage ? (
              <p className="dw-pkg__form-error">
                Another package is already in the cart. Finish that booking or clear the cart.
              </p>
            ) : null}
            {formError ? <p className="dw-pkg__form-error">{formError}</p> : null}
            {otherPackage ? (
              <button type="button" className="dw-pkg__search-btn" onClick={clearCart} disabled={busy}>
                Clear cart
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      <BookingFooterBar
        amount={footerAmount}
        summary={footerSummary}
        ctaLabel={step === 'cottage' ? 'Proceed to Book' : 'View cottages'}
        disabled={step === 'cottage' && (busy || cottageLoading || otherPackage)}
        onCta={() => {
          if (step !== 'cottage') {
            setTab('cottages')
            return
          }
          proceedToBook()
        }}
      />
    </section>
  )
}
