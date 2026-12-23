import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  addNewBooking,
  addToCart,
  BOOKING_TYPE,
  deleteAllCartItems,
  DEPARTMENT_ID,
  fetchCart,
  fetchOrderStatus,
  fetchRoomCalendar,
  initiateCardTransaction,
  PARK_ID,
  PAYMENT_TYPE,
  saveCardPayment,
} from '../features/deccanwood/api/booking'
import { fetchPackageRooms, roomPriceForGuests } from '../features/deccanwood/api/forestSafari'
import { loadDeccanwoodAuth } from '../features/deccanwood/lib/authSession'
import { notifyBookingResult } from '../features/deccanwood/lib/nativeBridge'
import { bookingTimestamp, openDeccanwoodPaytm } from '../features/deccanwood/lib/deccanwoodPaytm'
import {
  calculateStayPrice,
  cartMatchesSelection,
  combineDateTime,
  dateOnly,
  nextDay,
  resolveStayDates,
  staySummary,
  tierForGuests,
} from '../features/deccanwood/lib/stayPrice'
import { BookingFooterBar } from '../features/deccanwood/components/BookingFooterBar'
import { CountStepper } from '../features/deccanwood/components/CountStepper'
import { ForestAppBar } from '../features/deccanwood/components/ForestAppBar'
import { ForestCalendarPanel } from '../features/deccanwood/components/ForestCalendarPanel'
import { PriceSummaryCard } from '../features/deccanwood/components/PriceSummaryCard'
import { CalendarIcon } from '../features/deccanwood/components/icons'
import '../features/deccanwood/components/deccanwoodShared.css'
import {
  formatForestDate,
  loadBookingState,
  saveBookingState,
} from '../features/deccanwood/lib/bookingState'
import './ForestCalendarPage.css'
import './ForestPaymentPage.css'
import './PackagesPage.css'

const METHODS = [
  { id: 'upi', label: 'UPI', hint: 'GPay · PhonePe · Paytm' },
  { id: 'card', label: 'Credit / Debit Card', hint: 'Visa, Mastercard, RuPay' },
  { id: 'netbanking', label: 'Net Banking', hint: 'All major banks' },
]

function PersonGlyph() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="8" r="3" stroke="currentColor" strokeWidth="1.7" />
      <path
        d="M5.5 19c1.6-3 4-4.4 6.5-4.4S17 16 18.5 19"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  )
}

function HomeGlyph() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1v-9.5Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function cottageDraftFromBooking(state) {
  return {
    cottages: state.cottages || 1,
    cottageId: state.cottageId || null,
    cottageName: state.cottageName || null,
    cottagePrice: state.cottagePrice ?? null,
  }
}

function cottageDraftChanged(draft, state) {
  if (!draft) return false
  return (
    draft.cottages !== (state.cottages || 1) ||
    draft.cottageId !== (state.cottageId || null) ||
    draft.cottageName !== (state.cottageName || null) ||
    Number(draft.cottagePrice) !== Number(state.cottagePrice ?? null)
  )
}

function checkoutDate(checkIn, checkOut) {
  if (checkIn && checkOut && checkOut > checkIn) return checkOut
  return checkIn ? nextDay(checkIn) : checkOut
}

function pickRoom(rooms, state) {
  const id = state?.cottageId || state?.roomId
  const match = (rooms || []).find(
    (room) => String(room.roomId) === String(id) || String(room.id) === String(id),
  )
  if (match) return match
  if (!rooms?.length) return null
  const guests = state?.guests || state?.noOfPersons || 1
  return [...rooms].sort(
    (a, b) => roomPriceForGuests(a, guests) - roomPriceForGuests(b, guests),
  )[0]
}

function stayQuote(room, calendar, selection) {
  if (!room || !selection?.checkIn) return null
  const checkOut = checkoutDate(selection.checkIn, selection.checkOut)
  return calculateStayPrice({
    checkIn: selection.checkIn,
    checkOut,
    roomCount: selection.cottages,
    pricingTier: tierForGuests(room.pricingDetails, selection.guests),
    calendar: calendar?.length ? calendar : room.calendar,
    tariffPerDay: room.tariffPerDay || room.pricePerNight,
    roomLimit: room.roomLimit,
    hasDiscount: room.hasDiscount,
    discountType: room.discountType,
    discountValue: room.discountValue,
    cartLines: [],
    packageId: selection.packageId,
    roomId: room.roomId,
  })
}

function displayTotal(cart, room, calendar, selection) {
  const stay = stayQuote(room, calendar, selection)
  const roomId = room?.roomId
  if (cartMatches(cart, { ...selection, roomId }) && Number(cart.grandTotal) > 0) {
    return { total: Number(cart.grandTotal), stay }
  }
  return { total: stay?.payable ?? 0, stay }
}

function lineFromAdd(body, payload) {
  const cartId = body?.cartItemId ?? body?.cartId ?? body?.data?.cartItemId
  if (cartId == null || cartId === '') return null
  const amount = Number(body?.amountAfterDiscount ?? body?.amount ?? payload.amount) || 0
  return {
    cartId,
    packageId: payload.packageId,
    roomId: payload.roomId,
    roomCount: payload.roomCount,
    noOfPersons: Number(body?.noOfPersons ?? payload.noOfPersons) || 1,
    roomFromDate: payload.roomFromDate,
    roomToDate: payload.roomToDate,
    amount: Number(body?.amount ?? payload.amount) || amount,
    discountAmount: Number(body?.discountAmount ?? payload.discountAmount) || 0,
    discountType: body?.discountType || '',
    cartTotalAmount: amount,
    perDayTariff: body?.perDayTariff,
  }
}

function cartMatches(cart, selection) {
  return cartMatchesSelection(cart, {
    ...selection,
    checkOut: checkoutDate(selection.checkIn, selection.checkOut),
  })
}

export function ForestPaymentPage() {
  const navigate = useNavigate()
  const [booking, setBooking] = useState(() => loadBookingState())
  const [method, setMethod] = useState(booking.paymentMethod || 'upi')
  const [calendarOpen, setCalendarOpen] = useState(false)
  const [guestsOpen, setGuestsOpen] = useState(false)
  const [cottageOpen, setCottageOpen] = useState(false)
  const [guestsDraft, setGuestsDraft] = useState(null)
  const [cottageDraft, setCottageDraft] = useState(null)
  const [payError, setPayError] = useState('')
  const [paying, setPaying] = useState(false)
  const [rooms, setRooms] = useState([])
  const [calendarDays, setCalendarDays] = useState([])

  const guestsBlockRef = useRef(null)
  const cottageBlockRef = useRef(null)
  const guestsDraftRef = useRef(null)
  const cottageDraftRef = useRef(null)
  const bookingRef = useRef(booking)
  const roomsRef = useRef([])
  const calendarRef = useRef([])

  const packageId = booking.packageId || booking.destinationId
  const packageName = booking.packageName || booking.destinationName
  const calendarDates = resolveStayDates(booking.checkIn, booking.checkOut)
  const displayGuests = guestsOpen && guestsDraft != null ? guestsDraft : booking.guests || 1
  const displayCottage =
    cottageOpen && cottageDraft != null ? cottageDraft : cottageDraftFromBooking(booking)
  const room = pickRoom(rooms, {
    ...booking,
    guests: displayGuests,
    cottageId: displayCottage.cottageId,
    roomId: displayCottage.cottageId || booking.roomId,
  })
  const priced = displayTotal(booking.cart, room, calendarDays, {
    checkIn: booking.checkIn,
    checkOut: booking.checkOut,
    guests: displayGuests,
    cottages: displayCottage.cottages || 1,
    packageId,
  })
  const stay = priced.stay
  const stayReady = Boolean(room && stay)
  const totalAmount = stayReady
    ? priced.total || 0
    : priced.total || Number(booking.amount) || 0
  const nights = stay?.nights || booking.nights || 1
  const breakdown = {
    nights,
    cottageLine: totalAmount,
    guestLine: 0,
    taxes: 0,
    totalAmount,
    summaryLabel: `${staySummary(nights, displayCottage.cottages || 1, displayGuests)} · ₹${Math.round(totalAmount)}`,
  }
  const guestMax = (room?.pricingDetails || []).reduce(
    (max, row) => Math.max(max, Number(row.numberOfPersonsAllowed) || 0),
    0,
  ) || 12
  const cottageMax = calendarDays.length && stay
    ? Math.max(stay.maxCottages, 1)
    : Math.max(displayCottage.cottages || 1, room?.noOfHousesAvailable || room?.roomLimit || 10)
  const calendarPrices = useMemo(() => {
    const rows = calendarDays.length ? calendarDays : room?.calendar || []
    const map = {}
    for (const row of rows) {
      const day = dateOnly(row?.date)
      const price = Number(row?.amountAfterDiscount ?? row?.price)
      if (day && Number.isFinite(price)) map[day] = price
    }
    return Object.keys(map).length ? map : null
  }, [calendarDays, room])

  useEffect(() => {
    bookingRef.current = booking
  }, [booking])

  useEffect(() => {
    guestsDraftRef.current = guestsDraft
  }, [guestsDraft])

  useEffect(() => {
    cottageDraftRef.current = cottageDraft
  }, [cottageDraft])

  useEffect(() => {
    roomsRef.current = rooms
  }, [rooms])

  useEffect(() => {
    calendarRef.current = calendarDays
  }, [calendarDays])

  useEffect(() => {
    setRooms([])
    setCalendarDays([])
  }, [packageId])

  useEffect(() => {
    if (!packageId || !booking.checkIn) return undefined
    let ignore = false
    const checkOut = checkoutDate(booking.checkIn, booking.checkOut)
    fetchPackageRooms({
      packageId,
      fromDate: booking.checkIn,
      toDate: checkOut,
      fromTime: booking.checkInTime,
      toTime: booking.checkOutTime,
    })
      .then((rows) => {
        if (!ignore) setRooms(rows)
      })
      .catch(() => {
        if (!ignore) setRooms([])
      })
    return () => {
      ignore = true
    }
  }, [packageId, booking.checkIn, booking.checkOut, booking.checkInTime, booking.checkOutTime])

  useEffect(() => {
    const roomId = booking.roomId || booking.cottageId
    if (!packageId || !roomId) {
      setCalendarDays([])
      return undefined
    }
    let ignore = false
    fetchRoomCalendar(packageId, roomId)
      .then((days) => {
        if (!ignore) setCalendarDays(days)
      })
      .catch(() => {
        if (!ignore) setCalendarDays([])
      })
    return () => {
      ignore = true
    }
  }, [packageId, booking.roomId, booking.cottageId])

  useEffect(() => {
    if (!rooms.length || !packageId) return
    const selected = booking.roomId || booking.cottageId
    const exists = rooms.some((row) => String(row.roomId) === String(selected))
    if (exists) return
    const next = pickRoom(rooms, { ...booking, roomId: null, cottageId: null })
    if (!next) return
    const quoted = displayTotal(null, next, calendarRef.current, {
      checkIn: booking.checkIn,
      checkOut: booking.checkOut,
      guests: booking.guests || 1,
      cottages: booking.cottages || 1,
      packageId,
    })
    const saved = saveBookingState({
      roomId: next.roomId,
      roomName: next.name,
      cottageId: next.id,
      cottageName: next.name,
      image: next.image || booking.image,
      cottagePrice: roomPriceForGuests(next, booking.guests || 1),
      amount: quoted.total || null,
      discountAmount: quoted.stay?.discount || 0,
    })
    setBooking(saved)
    bookingRef.current = saved
  }, [rooms, packageId, booking.roomId, booking.cottageId, booking.image])

  function persist(patch) {
    const next = saveBookingState(patch)
    setBooking(next)
    bookingRef.current = next
    return next
  }

  function pricePatch(current, guests, cottages, cottageId) {
    const selection = {
      ...current,
      guests,
      cottages,
      cottageId: cottageId || current.cottageId,
      roomId: cottageId || current.roomId,
    }
    const nextRoom = pickRoom(roomsRef.current, selection)
    const selectionPrice = {
      checkIn: current.checkIn,
      checkOut: current.checkOut,
      guests,
      cottages,
      packageId: current.packageId || current.destinationId,
    }
    const pricedNow = displayTotal(current.cart, nextRoom, calendarRef.current, selectionPrice)
    return {
      amount: pricedNow.total || current.amount,
      discountAmount: pricedNow.stay?.discount ?? 0,
      cottagePrice: nextRoom ? roomPriceForGuests(nextRoom, guests) : current.cottagePrice,
    }
  }

  function commitGuestsEdit() {
    if (!guestsOpen) return
    const draft = guestsDraftRef.current
    const current = bookingRef.current
    const savedGuests = current.guests || 1
    if (draft != null && draft !== savedGuests) {
      persist({
        guests: draft,
        ...pricePatch(current, draft, current.cottages || 1, current.cottageId),
      })
    }
    setGuestsOpen(false)
    setGuestsDraft(null)
    guestsDraftRef.current = null
  }

  function commitCottageEdit() {
    if (!cottageOpen) return
    const draft = cottageDraftRef.current
    const current = bookingRef.current
    if (cottageDraftChanged(draft, current)) {
      persist({
        cottages: draft.cottages,
        cottageId: draft.cottageId,
        cottageName: draft.cottageName,
        ...pricePatch(current, current.guests || 1, draft.cottages, draft.cottageId),
      })
    }
    setCottageOpen(false)
    setCottageDraft(null)
    cottageDraftRef.current = null
  }

  function openGuestsEdit() {
    commitCottageEdit()
    const nextDraft = bookingRef.current.guests || 1
    setGuestsDraft(nextDraft)
    guestsDraftRef.current = nextDraft
    setGuestsOpen(true)
  }

  function openCottageEdit() {
    commitGuestsEdit()
    const nextDraft = cottageDraftFromBooking(bookingRef.current)
    setCottageDraft(nextDraft)
    cottageDraftRef.current = nextDraft
    setCottageOpen(true)
  }

  useEffect(() => {
    if (!guestsOpen && !cottageOpen) return undefined

    function onPointerDown(event) {
      const target = event.target
      if (!(target instanceof Node)) return

      if (guestsOpen && guestsBlockRef.current && !guestsBlockRef.current.contains(target)) {
        commitGuestsEdit()
      }
      if (cottageOpen && cottageBlockRef.current && !cottageBlockRef.current.contains(target)) {
        commitCottageEdit()
      }
    }

    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [guestsOpen, cottageOpen])

  function goBack() {
    commitGuestsEdit()
    commitCottageEdit()
    if (typeof window !== 'undefined' && window.history.length > 1) {
      navigate(-1)
      return
    }
    navigate('/deccanwood-view/contact')
  }

  function editPackage() {
    commitGuestsEdit()
    commitCottageEdit()
    const parkId = booking.parkId || '1'
    navigate(
      `/deccanwood-view/packages?parkId=${encodeURIComponent(parkId)}&from=payment`,
    )
  }

  function applyCalendarDates({ checkIn, checkOut, nights }) {
    const current = bookingRef.current
    const end = checkoutDate(checkIn, checkOut)
    const priced = pricePatch(
      { ...current, checkIn, checkOut: end },
      current.guests || 1,
      current.cottages || 1,
      current.cottageId,
    )
    persist({
      checkIn,
      checkOut: end,
      nights,
      date: checkIn,
      ...priced,
    })
    setCalendarOpen(false)
  }

  async function syncCart(latest) {
    const guests = Number(latest.noOfPersons || latest.guests) || 1
    const cottages = Number(latest.roomCount || latest.cottages) || 1
    const nextRoom = pickRoom(roomsRef.current, latest)
    const selectionPrice = {
      checkIn: latest.checkIn,
      checkOut: latest.checkOut,
      guests,
      cottages,
      packageId: latest.packageId || latest.destinationId,
    }
    const pricedNow = displayTotal(latest.cart, nextRoom, calendarRef.current, selectionPrice)
    const quoted = pricedNow.stay
    let cart = await fetchCart()
    const selection = {
      packageId: latest.packageId || latest.destinationId,
      roomId: nextRoom?.roomId || latest.roomId,
      checkIn: latest.checkIn,
      checkOut: latest.checkOut,
      guests,
      cottages,
    }
    if (cartMatches(cart, selection) && Number(cart.grandTotal) > 0) {
      return { cart, amount: Number(cart.grandTotal) }
    }
    if (!nextRoom || !quoted?.nightDates?.length) {
      throw new Error('This package price is still loading. Try again.')
    }
    if (calendarRef.current.length && quoted.maxCottages < cottages) {
      throw new Error('Not enough cottages are free for these nights.')
    }
    if (cart.lines?.length) await deleteAllCartItems()
    const end = checkoutDate(latest.checkIn, latest.checkOut)
    const addedPayload = {
      packageId: selection.packageId,
      roomId: nextRoom.roomId,
      roomFromDate: combineDateTime(latest.checkIn, latest.checkInTime),
      roomToDate: combineDateTime(end, latest.checkOutTime),
      roomCount: cottages,
      discountAmount: quoted.discount,
      amount: pricedNow.total || quoted.payable,
      noOfPersons: guests,
    }
    const added = await addToCart(addedPayload)
    const created = lineFromAdd(added, addedPayload)
    cart = await fetchCart()
    const listed = (cart.lines || []).some(
      (line) => created && String(line.cartId) === String(created.cartId),
    )
    if (!listed && created) {
      cart = {
        lines: [created],
        amount: created.amount,
        discountAmount: created.discountAmount,
        grandTotal: created.cartTotalAmount || created.amount,
      }
    }
    const cartAmount = cartMatches(cart, selection) ? Number(cart.grandTotal) : 0
    const shown = cartAmount > 0 ? cartAmount : pricedNow.total || quoted.payable
    const amount = shown > 0 ? shown : Number(cart.grandTotal)
    if (!cart.lines?.length || !Number.isFinite(amount)) {
      throw new Error(added?.message || 'Could not add this cottage to the cart.')
    }
    saveBookingState({
      cart,
      amount,
      discountAmount: cart.discountAmount,
      roomId: nextRoom.roomId,
      roomName: nextRoom.name,
    })
    return { cart, amount }
  }

  async function proceed() {
    commitGuestsEdit()
    commitCottageEdit()
    const latest = loadBookingState()
    const auth = loadDeccanwoodAuth()
    const user = auth?.user || {}
    const userId = user.UserId || user.userId || ''
    const phone = user.PhoneNumber || user.phoneNumber || auth?.mobile || ''
    const contact = latest.contact || {}
    setPaying(true)
    setPayError('')
    let cart
    let amount
    try {
      const synced = await syncCart(latest)
      cart = synced.cart
      amount = synced.amount
    } catch (err) {
      setPayError(err?.message || 'Could not update the price')
      setPaying(false)
      return
    }
    const line = cart.lines[0]
    let orderId = ''
    const stayEnd = checkoutDate(latest.checkIn, latest.checkOut)
    const selectedCheckIn = latest.checkIn
      ? combineDateTime(latest.checkIn, latest.checkInTime)
      : ''
    const selectedCheckOut = stayEnd ? combineDateTime(stayEnd, latest.checkOutTime) : ''
    const bookingItems = (cart.lines || []).map((item) => ({
      packageId: Number(item.packageId) || 0,
      roomId: Number(item.roomId) || 0,
      checkIn:
        latest.checkIn && dateOnly(item.roomFromDate) === dateOnly(latest.checkIn)
          ? item.roomFromDate
          : selectedCheckIn || item.roomFromDate,
      checkOut:
        stayEnd && dateOnly(item.roomToDate) === dateOnly(stayEnd)
          ? item.roomToDate
          : selectedCheckOut || item.roomToDate,
      roomCount: Number(item.roomCount) || 1,
      tariffPerDay: Number(item.amount) || 0,
      discountType: item.discountType || '',
      discountValue: Number(item.discountAmount) || 0,
      amountAfterDiscount: Number(item.cartTotalAmount) || 0,
    }))
    try {
      const session = await initiateCardTransaction({
        amount,
        PackageId: Number(line.packageId) || 0,
        customerId: userId,
        isIOS: false,
        paymentType: PAYMENT_TYPE,
        parkId: PARK_ID,
        departmentId: DEPARTMENT_ID,
        bookingDate: bookingTimestamp(),
        bookingType: BOOKING_TYPE,
        mobileNumber: phone,
        bookingRequestjson: {
          firstName: contact.firstName || '',
          lastName: contact.lastName || '',
          emailId: contact.email || '',
          mobileNumber: contact.mobile || '',
          aadharNumber: contact.aadhaar || '',
          country: String(contact.countryId ?? ''),
          address: contact.address || '',
          town: contact.town || '',
          state: String(contact.stateId ?? ''),
          pincode: contact.pincode || '',
          remarks: contact.message || '',
          amount,
          userId,
          parkId: PARK_ID,
          paymentTransactionId: '',
          orderId: '',
          bookingItems,
        },
      })
      if (!session.orderId || !session.txnToken || !session.mid) {
        throw new Error('Payment session did not return order details')
      }
      orderId = session.orderId
      saveBookingState({
        orderId: session.orderId,
        txnToken: session.txnToken,
        mid: session.mid,
        paymentMethod: 'upi',
        amount,
      })
      const result = await openDeccanwoodPaytm({
        mid: session.mid,
        orderId: session.orderId,
        txnToken: session.txnToken,
        amount,
      })
      if (result.status !== 'TXN_SUCCESS') {
        const cancelled = result.status === 'CLOSED' || result.status === 'APP_CLOSED'
        notifyBookingResult({
          status: cancelled ? 'CANCELLED' : 'FAILED',
          orderId: session.orderId,
          paymentStatus: result.status || (cancelled ? 'CLOSED' : 'TXN_FAILURE'),
        })
        setPayError('Payment was not completed.')
        return
      }
      await saveCardPayment({
        orderId: session.orderId,
        responseJson: JSON.stringify(result.raw || {}),
        cardType: result.raw?.PAYMENTMODE || result.raw?.paymentMode || '',
      })
      await fetchOrderStatus(session.orderId)
      await addNewBooking({
        firstName: contact.firstName || '',
        lastName: contact.lastName || '',
        emailId: contact.email || '',
        mobileNumber: contact.mobile || '',
        aadharNumber: contact.aadhaar || '',
        country: String(contact.countryId ?? ''),
        address: contact.address || '',
        town: contact.town || '',
        state: String(contact.stateId ?? ''),
        pincode: contact.pincode || '',
        remarks: contact.message || '',
        amount,
        userId,
        parkId: PARK_ID,
        packageId: null,
        roomId: null,
        paymentTransactionId: session.orderId,
        orderId: session.orderId,
        bookingItems: bookingItems.map((item, index) => {
          const line =
            (cart.lines || []).find(
              (row) =>
                String(row.roomId) === String(item.roomId) &&
                dateOnly(row.roomFromDate) === dateOnly(item.checkIn) &&
                dateOnly(row.roomToDate) === dateOnly(item.checkOut),
            ) || cart.lines[index]
          return {
            ...item,
            cartItemId: line?.cartId ?? line?.cartItemId ?? 0,
          }
        }),
      })
      navigate(`/deccanwood-view/success?orderId=${encodeURIComponent(session.orderId)}`)
    } catch (err) {
      notifyBookingResult({
        status: 'FAILED',
        orderId,
        paymentStatus: 'TXN_FAILURE',
      })
      setPayError(err?.message || 'Payment could not be completed')
    } finally {
      setPaying(false)
    }
  }

  const locationLabel =
    booking.location?.label ||
    [booking.location?.area, booking.location?.district].filter(Boolean).join(', ') ||
    'Telangana'

  return (
    <section className="dw-pay">
      <ForestAppBar title="Select Payment Options" onBack={goBack} />

      <div className="dw-pay__body">
        <section className="dw-pay__summary">
          <div className="dw-pay__park">
            {booking.image ? <img src={booking.image} alt="" draggable={false} /> : null}
            <div>
              <strong>{packageName || 'Selected package'}</strong>
              <span>{locationLabel}</span>
            </div>
            <button type="button" className="dw-pay__edit" onClick={editPackage}>
              Edit
            </button>
          </div>

          <div className="dw-pay__line">
            <CalendarIcon size={16} />
            <span>
              {formatForestDate(booking.checkIn)} – {formatForestDate(booking.checkOut)} |{' '}
              {breakdown.nights} Night{breakdown.nights === 1 ? '' : 's'}
            </span>
            <button
              type="button"
              className="dw-pay__edit"
              onClick={() => {
                commitGuestsEdit()
                commitCottageEdit()
                setCalendarOpen(true)
              }}
            >
              Edit
            </button>
          </div>

          <div className="dw-pay__block" ref={guestsBlockRef}>
            <div className="dw-pay__line">
              <span className="dw-pay__icon">
                <PersonGlyph />
              </span>
              <span>{displayGuests} Guests</span>
              <button
                type="button"
                className="dw-pay__edit"
                onClick={() => {
                  if (guestsOpen) {
                    commitGuestsEdit()
                    return
                  }
                  openGuestsEdit()
                }}
              >
                Edit
              </button>
            </div>
            {guestsOpen ? (
              <div className="dw-pay__expand">
                <CountStepper
                  className="dw-pay__stepper"
                  icon={<PersonGlyph />}
                  title="Guests"
                  subtitle="Adults and children"
                  value={displayGuests}
                  min={1}
                  max={guestMax}
                  onChange={(value) => {
                    setGuestsDraft(value)
                    guestsDraftRef.current = value
                  }}
                />
              </div>
            ) : null}
          </div>

          <div className="dw-pay__block" ref={cottageBlockRef}>
            <div className="dw-pay__line">
              <span className="dw-pay__icon">
                <HomeGlyph />
              </span>
              <span>
                {displayCottage.cottages || 1} Cottage
                {(displayCottage.cottages || 1) === 1 ? '' : 's'}
                {displayCottage.cottageName ? ` · ${displayCottage.cottageName}` : ''}
              </span>
              <button
                type="button"
                className="dw-pay__edit"
                onClick={() => {
                  if (cottageOpen) {
                    commitCottageEdit()
                    return
                  }
                  openCottageEdit()
                }}
              >
                Edit
              </button>
            </div>
            {cottageOpen ? (
              <div className="dw-pay__expand">
                <CountStepper
                  className="dw-pay__stepper"
                  icon={<HomeGlyph />}
                  title="Cottages"
                  subtitle="Number of cottages"
                  value={displayCottage.cottages || 1}
                  min={1}
                  max={cottageMax}
                  onChange={(value) => {
                    setCottageDraft((current) => {
                      const next = {
                        ...(current || cottageDraftFromBooking(bookingRef.current)),
                        cottages: value,
                      }
                      cottageDraftRef.current = next
                      return next
                    })
                  }}
                />
                {rooms.length > 0 ? (
                  <div className="dw-pay__cottages" role="listbox" aria-label="Select cottage">
                    {rooms.map((cottage) => {
                      const selected = String(displayCottage.cottageId) === String(cottage.id)
                      const nightly = roomPriceForGuests(cottage, displayGuests)
                      return (
                        <button
                          key={cottage.id}
                          type="button"
                          role="option"
                          aria-selected={selected}
                          className={`dw-pay__cottage${selected ? ' is-selected' : ''}`}
                          onClick={() => {
                            setCottageDraft((current) => {
                              const next = {
                                ...(current || cottageDraftFromBooking(bookingRef.current)),
                                cottageId: cottage.id,
                                cottageName: cottage.name,
                                cottagePrice: nightly,
                              }
                              cottageDraftRef.current = next
                              return next
                            })
                          }}
                        >
                          {cottage.image ? <img src={cottage.image} alt="" draggable={false} /> : null}
                          <div className="dw-pay__cottage-body">
                            <strong>{cottage.name}</strong>
                            <span>{cottage.guestsLabel}</span>
                            <span>{cottage.specs}</span>
                            <em>₹{nightly} / night</em>
                          </div>
                        </button>
                      )
                    })}
                  </div>
                ) : (
                  <p className="dw-pay__expand-empty">No cottages available for this package.</p>
                )}
              </div>
            ) : null}
            {calendarDays.length && stay && stay.maxCottages < (displayCottage.cottages || 1) ? (
              <p className="dw-pay__expand-empty">
                Only {stay.maxCottages} {stay.maxCottages === 1 ? 'cottage is' : 'cottages are'} free for these nights.
              </p>
            ) : null}
          </div>
        </section>

        <PriceSummaryCard
          nights={breakdown.nights}
          cottages={displayCottage.cottages || 1}
          guests={displayGuests}
          cottageLine={breakdown.cottageLine}
          guestLine={breakdown.guestLine}
          taxes={breakdown.taxes}
          totalAmount={breakdown.totalAmount}
        />

        <section className="dw-pay__methods">
          <h3>Select Payment Method</h3>
          {METHODS.map((item) => (
            <label key={item.id} className={`dw-pay__method${method === item.id ? ' is-selected' : ''}`}>
              <div>
                <strong>{item.label}</strong>
                <span>{item.hint}</span>
              </div>
              <input
                type="radio"
                name="payment-method"
                checked={method === item.id}
                onChange={() => setMethod(item.id)}
              />
            </label>
          ))}
        </section>
      </div>

      {payError ? <p className="dw-pay__expand-empty">{payError}</p> : null}

      <BookingFooterBar
        amount={breakdown.totalAmount}
        summary={breakdown.summaryLabel}
        ctaLabel={paying ? 'Please wait…' : 'Proceed to Book'}
        disabled={paying}
        onCta={proceed}
      />

      {calendarOpen ? (
        <div className="dw-cal-popup" role="dialog" aria-modal="true" aria-label="Select dates">
          <button
            type="button"
            className="dw-cal-popup__backdrop"
            aria-label="Close calendar"
            onClick={() => setCalendarOpen(false)}
          />
          <div className="dw-cal-popup__panel">
            <ForestCalendarPanel
              key={`${booking.checkIn}-${booking.checkOut}`}
              popup
              title="Starting Date"
              initialCheckIn={calendarDates.checkIn}
              initialCheckOut={calendarDates.checkOut}
              monthCount={6}
              startFrom={new Date(`${calendarDates.checkIn}T12:00:00`)}
              priceByDate={calendarPrices}
              onBack={() => setCalendarOpen(false)}
              onApply={applyCalendarDates}
            />
          </div>
        </div>
      ) : null}
    </section>
  )
}
