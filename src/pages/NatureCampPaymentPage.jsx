import { useEffect, useMemo, useRef, useState } from 'react'
import QRCode from 'react-qr-code'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { BookingFooterBar } from '../features/deccanwood/components/BookingFooterBar'
import { ForestAppBar } from '../features/deccanwood/components/ForestAppBar'
import { CalendarIcon } from '../features/deccanwood/components/icons'
import '../features/deccanwood/components/deccanwoodShared.css'
import { formatForestDate } from '../features/deccanwood/lib/bookingState'
import { openDeccanwoodPaytm } from '../features/deccanwood/lib/deccanwoodPaytm'
import {
  PARK_APK_VERSION,
  PARK_MOBILE_MODEL,
  PARK_PAYMENT_TYPE,
  addParkBookingDetails,
  addParkBookingFailure,
  apiMessage,
  fetchNatureCamps,
  fetchParkDetails,
  fetchParkHolidays,
  fetchParkOrderStatus,
  initiateParkPayment,
  parseParkBookingId,
  parseParkOrderStatus,
  parseParkPaymentSession,
  resolveParkCustomerId,
  resolveParkMobile,
} from '../features/natureCamps/api/parkApi'
import { ParkCalendarPopup } from '../features/natureCamps/components/ParkCalendar'
import { ParkFacilityCard, TicketGlyph } from '../features/natureCamps/components/ParkFacilityCard'
import { ParkPriceSummary } from '../features/natureCamps/components/ParkPriceSummary'
import {
  natureCampBookPath,
  natureCampCalendarPath,
  natureCampPaymentPath,
  natureCampSuccessPath,
} from '../features/natureCamps/lib/natureCampPlace'
import {
  clearParkPayment,
  emptyParkBooking,
  loadParkBooking,
  loadParkPayment,
  saveConfirmedParkBooking,
  saveParkBooking,
  saveParkPayment,
  saveSelectedPark,
} from '../features/natureCamps/lib/parkBookingState'
import {
  facilityAllowedOnDate,
  firstBookableDate,
  isBookableDate,
} from '../features/natureCamps/lib/parkDates'
import {
  isDeccanwoodPark,
  mapNatureCamp,
  mapParkDetails,
  mapParkHolidays,
} from '../features/natureCamps/lib/parkMap'
import {
  formatParkMoney,
  grandTotal,
  guideSelectionError,
  reconcileSelection,
  selectionGroups,
  ticketCount,
  toBookingDetails,
  updateSelection,
} from '../features/natureCamps/lib/parkPrice'
import './ForestPaymentPage.css'
import './NatureCampPaymentPage.css'

const FAIL_HINT =
  'If the amount has been deducted from your account, please check the My Ticket tab under Failed Transactions for more details.'

const METHODS = [
  { id: 'upi', label: 'UPI', hint: 'GPay · PhonePe · Paytm' },
  { id: 'card', label: 'Credit / Debit Card', hint: 'Visa, Mastercard, RuPay' },
  { id: 'netbanking', label: 'Net Banking', hint: 'All major banks' },
]

const POLL_MS = 3000
const LINK_TIMEOUT_MS = 240000

function isIosDevice() {
  return /iPad|iPhone|iPod/i.test(navigator.userAgent || '')
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function bookingStamp(iso) {
  return iso ? `${iso}T00:00:00` : new Date().toISOString()
}

function pendingFor(parkId) {
  const pending = loadParkPayment()
  return pending?.orderId && pending.parkId === parkId && !pending.bookingId ? pending : null
}

export function NatureCampPaymentPage() {
  const { parkId } = useParams()
  return <ParkPayment key={parkId} parkId={parkId} />
}

function ParkPayment({ parkId }) {
  const navigate = useNavigate()
  const location = useLocation()
  const [booking, setBooking] = useState(loadParkBooking)
  const [detail, setDetail] = useState(null)
  const [holidays, setHolidays] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [editing, setEditing] = useState(location.state?.edit || '')
  const [openFacility, setOpenFacility] = useState(
    () => Object.values(loadParkBooking().selection || {})[0]?.facilityId || '',
  )
  const [parks, setParks] = useState(null)
  const [parksError, setParksError] = useState('')
  const [method, setMethod] = useState('upi')
  const [phase, setPhase] = useState('ready')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(() => pendingFor(parkId))
  const [payLink, setPayLink] = useState('')
  const busyRef = useRef(false)
  const aliveRef = useRef(true)
  const cancelRef = useRef(false)
  const parkBlockRef = useRef(null)
  const facilityBlockRef = useRef(null)

  const valid = booking.parkId === parkId && !booking.completed && Boolean(booking.bookingDate)
  const total = valid ? grandTotal(booking.selection) : 0
  const tickets = valid ? ticketCount(booking.selection) : 0
  const groups = valid ? selectionGroups(booking.selection) : []
  const busy = phase === 'paying' || phase === 'waiting' || phase === 'verifying'

  useEffect(() => {
    aliveRef.current = true
    return () => {
      aliveRef.current = false
    }
  }, [])

  useEffect(() => {
    if (!valid) navigate(natureCampCalendarPath(parkId), { replace: true })
  }, [navigate, parkId, valid])

  useEffect(() => {
    if (!valid) return undefined
    const controller = new AbortController()
    const { signal } = controller
    Promise.all([fetchParkDetails(parkId, { signal }), fetchParkHolidays(parkId, { signal })])
      .then(([rawDetail, rawHolidays]) => {
        if (signal.aborted) return
        const mapped = mapParkDetails(rawDetail, parkId)
        const holidayState = mapParkHolidays(rawHolidays)
        setDetail(mapped)
        setHolidays(holidayState)
        setLoadError('')
        const current = loadParkBooking()
        if (current.parkId !== parkId || busyRef.current || pendingFor(parkId)?.paid) return
        const bookingDate = isBookableDate(current.bookingDate, holidayState)
          ? current.bookingDate
          : firstBookableDate(holidayState) || current.bookingDate
        const allowed = mapped.facilities.filter((item) => facilityAllowedOnDate(item, bookingDate))
        const selection = reconcileSelection(current.selection, allowed)
        setOpenFacility((id) => id || allowed[0]?.id || '')
        setBooking(
          saveParkBooking({
            parkName: mapped.parkName || current.parkName,
            bookingDate,
            selection,
            totalAmount: grandTotal(selection),
          }),
        )
      })
      .catch((err) => {
        if (signal.aborted || err?.name === 'AbortError') return
        setLoadError(err?.message || 'Could not load park details.')
      })
    return () => controller.abort()
  }, [parkId, reloadKey, valid])

  useEffect(() => {
    if (editing !== 'park' || parks) return undefined
    const controller = new AbortController()
    fetchNatureCamps({ signal: controller.signal })
      .then((rows) => {
        if (controller.signal.aborted) return
        setParks(
          rows
            .map(mapNatureCamp)
            .filter((park) => park.parkId && park.isActive && !isDeccanwoodPark(park)),
        )
        setParksError('')
      })
      .catch((err) => {
        if (controller.signal.aborted || err?.name === 'AbortError') return
        setParksError(err?.message || 'Could not load parks.')
      })
    return () => controller.abort()
  }, [editing, parks])

  const facilities = useMemo(
    () =>
      (detail?.facilities || []).filter((item) => facilityAllowedOnDate(item, booking.bookingDate)),
    [detail, booking.bookingDate],
  )
  const editLocked = busy || Boolean(pending?.paid)
  const guideError = guideSelectionError(booking.selection, facilities)

  useEffect(() => {
    if (editing !== 'park' && editing !== 'facility') return undefined

    function onPointerDown(event) {
      const target = event.target
      if (!(target instanceof Node)) return
      const block = editing === 'park' ? parkBlockRef.current : facilityBlockRef.current
      if (block && !block.contains(target)) setEditing('')
    }

    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [editing])

  function persist(selection, bookingDate = booking.bookingDate) {
    setBooking(saveParkBooking({ selection, bookingDate, totalAmount: grandTotal(selection) }))
    setError('')
  }

  function toggleEdit(section) {
    if (editLocked) return
    if (section === 'park') setParksError('')
    setEditing((current) => (current === section ? '' : section))
  }

  function choosePark(park) {
    if (park.parkId === parkId) {
      setEditing('')
      return
    }
    saveSelectedPark(park)
    saveParkBooking({
      ...emptyParkBooking(),
      parkId: park.parkId,
      parkName: park.parkName,
      image: park.image || '',
      city: park.city || '',
      departmentId: park.departmentId ?? null,
      latitude: park.latitude ?? null,
      longitude: park.longitude ?? null,
      bookingDate: booking.bookingDate,
      completed: false,
    })
    navigate(natureCampPaymentPath(park.parkId), { replace: true, state: { edit: 'facility' } })
  }

  function changeDate(nextDate) {
    const allowed = (detail?.facilities || []).filter((item) => facilityAllowedOnDate(item, nextDate))
    persist(reconcileSelection(booking.selection, allowed), nextDate)
    setEditing('')
  }

  function changeLine(facility, service, variant, quantity) {
    persist(updateSelection(booking.selection, facility, service, variant, quantity))
  }

  function retryLoad() {
    setLoadError('')
    setReloadKey((key) => key + 1)
  }

  function remember(next) {
    saveParkPayment(next)
    setPending(next)
  }

  function forget() {
    clearParkPayment()
    setPending(null)
  }

  function bookingPayload(orderId, failed = false) {
    return {
      totalAmount: total,
      userId: resolveParkCustomerId(),
      parkId,
      mobileModelNumber: PARK_MOBILE_MODEL,
      apkverion: PARK_APK_VERSION,
      transactionId: orderId || '',
      paymentMode: PARK_PAYMENT_TYPE,
      bookingDate: bookingStamp(booking.bookingDate),
      bookingDetailsReqDTOs: toBookingDetails(booking.selection),
      mobileNumber: resolveParkMobile(),
      isPaymentFailed: failed,
    }
  }

  function release(message) {
    busyRef.current = false
    saveParkBooking({ locked: false })
    if (!aliveRef.current) return
    setPayLink('')
    setPhase('failed')
    setError(message)
  }

  async function confirmBooking(orderId) {
    const existing = loadParkPayment()
    if (existing?.orderId === orderId && existing.bookingId) {
      navigate(natureCampSuccessPath(parkId, existing.bookingId), { replace: true })
      return
    }
    if (existing?.orderId === orderId && existing.creating) {
      release(`Your booking is being confirmed. ${FAIL_HINT}`)
      return
    }

    const payload =
      existing?.orderId === orderId && existing.payload ? existing.payload : bookingPayload(orderId)
    const paid = { orderId, parkId, paid: true, bookingId: '', payload }
    remember({ ...paid, creating: true })
    let created
    try {
      created = await addParkBookingDetails(payload)
    } catch (err) {
      remember({ ...paid, creating: false })
      throw err
    }
    if (created.httpStatus !== 200 || created.bodyStatus >= 400) {
      remember({ ...paid, creating: false })
      throw new Error(apiMessage(created.data, 'Could not create the booking'))
    }
    const bookingId = parseParkBookingId(created.data)
    if (!bookingId) {
      release(`Payment was received, but the booking reference is missing. ${FAIL_HINT}`)
      return
    }

    saveParkPayment({ orderId, parkId, paid: true, creating: false, bookingId })
    saveConfirmedParkBooking({
      bookingId,
      orderId,
      parkId,
      parkName: booking.parkName,
      image: booking.image,
      city: booking.city,
      latitude: booking.latitude,
      longitude: booking.longitude,
      bookingDate: booking.bookingDate,
      totalAmount: payload.totalAmount,
      mobile: resolveParkMobile(),
      paymentMode: PARK_PAYMENT_TYPE,
    })
    saveParkBooking({ locked: false, completed: true })
    navigate(natureCampSuccessPath(parkId, bookingId), { replace: true })
  }

  async function checkStatus(orderId) {
    const response = await fetchParkOrderStatus(orderId)
    const status = parseParkOrderStatus(response.data)
    return {
      ...status,
      isSuccess: response.httpStatus === 200 && status.isSuccess,
      message: status.resultMessage || apiMessage(response.data, 'Payment failed.'),
    }
  }

  async function settle(orderId, status) {
    if (status.isSuccess) {
      await confirmBooking(orderId)
      return
    }
    try {
      const stored = loadParkPayment()
      const base = stored?.orderId === orderId && stored.payload ? stored.payload : bookingPayload(orderId)
      await addParkBookingFailure({
        ...base,
        isPaymentFailed: true,
        resultStatus: status.resultStatus,
        resultMessage: status.resultMessage,
      })
    } catch {
      /* failure record is best-effort */
    }
    forget()
    release(`${status.message} ${FAIL_HINT}`)
  }

  async function verifyOrder(orderId, attempts = 5) {
    setPhase('verifying')
    let status = await checkStatus(orderId)
    for (let i = 1; i < attempts && !status.isSuccess && !status.isFailure; i += 1) {
      await wait(POLL_MS)
      if (!aliveRef.current) return
      status = await checkStatus(orderId)
    }
    await settle(orderId, status)
  }

  async function waitForLink(orderId, link) {
    setPayLink(link)
    setPhase('waiting')
    cancelRef.current = false
    if (!/^https?:/i.test(link)) window.location.href = link
    const deadline = Date.now() + LINK_TIMEOUT_MS
    while (aliveRef.current && !cancelRef.current && Date.now() < deadline) {
      await wait(POLL_MS)
      if (!aliveRef.current) return
      const status = await checkStatus(orderId).catch(() => null)
      if (status && (status.isSuccess || status.isFailure)) {
        setPayLink('')
        setPhase('verifying')
        await settle(orderId, status)
        return
      }
    }
    if (!aliveRef.current) return
    setPayLink('')
    await verifyOrder(orderId, 1)
  }

  async function startPayment() {
    if (busyRef.current) return
    const previous = pendingFor(parkId)
    if (!previous?.paid && (!(total > 0) || total !== Number(booking.totalAmount))) {
      setError('Booking total changed. Go back and review tickets.')
      return
    }
    if (!previous?.paid && guideError) {
      setError(guideError)
      return
    }
    const customerId = resolveParkCustomerId()
    if (!customerId) {
      setError('User id is missing. Reopen Forest Safari from the app.')
      return
    }

    busyRef.current = true
    setEditing('')
    saveParkBooking({ locked: true, totalAmount: total })
    setPhase('paying')
    setError('')

    try {
      if (previous?.paid) {
        setPhase('verifying')
        await confirmBooking(previous.orderId)
        return
      }
      if (previous?.orderId) {
        const earlier = await checkStatus(previous.orderId).catch(() => null)
        if (earlier?.isSuccess) {
          setPhase('verifying')
          await confirmBooking(previous.orderId)
          return
        }
      }

      const initiated = await initiateParkPayment({
        amount: total,
        customerId,
        paymentType: PARK_PAYMENT_TYPE,
        isIOS: isIosDevice(),
        parkId,
        departmentId: Number(booking.departmentId) || 0,
        bookingDate: bookingStamp(booking.bookingDate),
        mobileNumber: resolveParkMobile(),
        mobileModelNumber: PARK_MOBILE_MODEL,
        apkverion: PARK_APK_VERSION,
        bookingReqDTOs: bookingPayload('', false),
      })
      if (initiated.httpStatus === 205) {
        throw new Error(apiMessage(initiated.data, 'Payment could not be started'))
      }
      if (initiated.httpStatus === 404) {
        throw new Error(apiMessage(initiated.data, 'Payment service was not found'))
      }
      if (initiated.httpStatus < 200 || initiated.httpStatus >= 300) {
        throw new Error(apiMessage(initiated.data, `Payment failed (${initiated.httpStatus})`))
      }
      if (initiated.bodyStatus === 205 || initiated.bodyStatus >= 400) {
        throw new Error(apiMessage(initiated.data, 'Payment could not be started'))
      }

      const session = parseParkPaymentSession(initiated.data)
      if (!session.orderId) throw new Error(apiMessage(initiated.data, 'Payment order id is missing'))
      remember({
        orderId: session.orderId,
        parkId,
        paid: false,
        bookingId: '',
        payload: bookingPayload(session.orderId),
      })

      if (session.mid && session.txnToken) {
        setPhase('waiting')
        const result = await openDeccanwoodPaytm({
          mid: session.mid,
          orderId: session.orderId,
          txnToken: session.txnToken,
          amount: total,
        })
        if (!aliveRef.current) return
        const cancelled = result.status === 'CLOSED' || result.status === 'APP_CLOSED'
        if (cancelled) {
          setPhase('verifying')
          const status = await checkStatus(session.orderId)
          if (status.isSuccess) {
            await confirmBooking(session.orderId)
            return
          }
          forget()
          release('Payment was cancelled. You can try again.')
          return
        }
        await verifyOrder(session.orderId, result.status === 'TXN_SUCCESS' ? 8 : 2)
        return
      }

      if (session.redirectUrl) {
        await waitForLink(session.orderId, session.redirectUrl)
        return
      }

      forget()
      throw new Error('Payment checkout details are missing')
    } catch (err) {
      release(err?.message || 'Could not start payment')
    }
  }

  async function recheck() {
    if (busyRef.current || !pending?.orderId) return
    busyRef.current = true
    setError('')
    try {
      if (pending.paid) {
        setPhase('verifying')
        await confirmBooking(pending.orderId)
      } else {
        await verifyOrder(pending.orderId, 1)
      }
    } catch (err) {
      release(err?.message || FAIL_HINT)
    }
  }

  function goBack() {
    if (busy) return
    navigate(natureCampBookPath(parkId))
  }

  const ctaLabel = busy
    ? 'Please wait…'
    : pending?.paid
      ? 'Confirm booking'
      : phase === 'failed'
        ? 'Retry payment'
        : 'Proceed to Book'

  return (
    <section className="dw-pay nc-pay">
      <ForestAppBar title="Select Payment Options" onBack={goBack} />

      <div className="dw-pay__body">
        <section className="dw-pay__summary">
          <div className="dw-pay__block" ref={parkBlockRef}>
            <div className={`dw-pay__park${booking.image ? '' : ' nc-no-image'}`}>
              {booking.image ? <img src={booking.image} alt="" draggable={false} /> : null}
              <div>
                <strong>{booking.parkName || 'Park booking'}</strong>
                <span>{booking.city || 'Telangana'}</span>
              </div>
              <button
                type="button"
                className="dw-pay__edit"
                disabled={editLocked}
                aria-expanded={editing === 'park'}
                aria-label={editing === 'park' ? 'Close park list' : 'Edit park'}
                onClick={() => toggleEdit('park')}
              >
                {editing === 'park' ? 'Done' : 'Edit'}
              </button>
            </div>
            {editing === 'park' ? (
              <div className="dw-pay__expand nc-pay__expand">
                {parksError ? <p className="nc-pay__error">{parksError}</p> : null}
                {!parks && !parksError ? (
                  <p className="dw-pay__expand-empty" role="status">
                    Loading parks…
                  </p>
                ) : null}
                {parks ? (
                  <div className="dw-pay__cottages" role="listbox" aria-label="Select park">
                    {parks.map((park) => {
                      const selected = park.parkId === parkId
                      return (
                        <button
                          key={park.parkId}
                          type="button"
                          role="option"
                          aria-selected={selected}
                          className={`dw-pay__cottage${selected ? ' is-selected' : ''}${park.image ? '' : ' nc-no-image'}`}
                          onClick={() => choosePark(park)}
                        >
                          {park.image ? <img src={park.image} alt="" draggable={false} /> : null}
                          <div className="dw-pay__cottage-body">
                            <strong>{park.parkName}</strong>
                            {park.city ? <span>{park.city}</span> : null}
                          </div>
                        </button>
                      )
                    })}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="dw-pay__line">
            <CalendarIcon size={16} />
            <span>{formatForestDate(booking.bookingDate)}</span>
            <button
              type="button"
              className="dw-pay__edit"
              disabled={editLocked || !holidays}
              aria-label="Edit booking date"
              onClick={() => toggleEdit('date')}
            >
              Edit
            </button>
          </div>

          <div className="dw-pay__block" ref={facilityBlockRef}>
            <div className="dw-pay__line">
              <span className="dw-pay__icon">
                <TicketGlyph />
              </span>
              <span>
                {tickets} Ticket{tickets === 1 ? '' : 's'} · {groups.length} Facilit
                {groups.length === 1 ? 'y' : 'ies'}
              </span>
              <button
                type="button"
                className="dw-pay__edit"
                disabled={editLocked || !detail}
                aria-expanded={editing === 'facility'}
                aria-label={editing === 'facility' ? 'Done editing facilities' : 'Edit facilities'}
                onClick={() => toggleEdit('facility')}
              >
                {editing === 'facility' ? 'Done' : 'Edit'}
              </button>
            </div>
            {editing === 'facility' ? (
              <div className="dw-pay__expand nc-pay__expand">
                {!detail && !loadError ? (
                  <p className="dw-pay__expand-empty" role="status">
                    Loading facilities…
                  </p>
                ) : null}
                {detail && !facilities.length ? (
                  <p className="dw-pay__expand-empty">No facilities are available for this date.</p>
                ) : null}
                {facilities.map((facility) => (
                  <ParkFacilityCard
                    key={facility.id}
                    facility={facility}
                    expanded={openFacility === facility.id}
                    selection={booking.selection}
                    onToggle={() => setOpenFacility(openFacility === facility.id ? '' : facility.id)}
                    onChange={changeLine}
                  />
                ))}
              </div>
            ) : null}
          </div>

          {loadError ? (
            <div>
              <p className="nc-pay__error" role="alert">
                {loadError}
              </p>
              <button type="button" className="dw-pay__edit" onClick={retryLoad}>
                Try again
              </button>
            </div>
          ) : null}
          {detail && !(total > 0) && editing !== 'facility' ? (
            <p className="dw-pay__expand-empty">Select at least one facility to continue.</p>
          ) : null}
        </section>

        <ParkPriceSummary groups={groups} totalAmount={total} />

        {payLink ? (
          <section className="dw-pay__methods nc-pay__link">
            <h3>Complete your payment</h3>
            <QRCode value={payLink} size={180} />
            <a href={payLink} target={/^https?:/i.test(payLink) ? '_blank' : undefined} rel="noreferrer">
              Open payment app
            </a>
            <p role="status">Waiting for payment confirmation…</p>
            <button type="button" className="nc-pay__secondary" onClick={() => (cancelRef.current = true)}>
              Cancel
            </button>
          </section>
        ) : (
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
                  disabled={busy}
                  onChange={() => setMethod(item.id)}
                />
              </label>
            ))}
          </section>
        )}

        {phase === 'verifying' ? (
          <p className="nc-pay__status" role="status">
            Verifying payment…
          </p>
        ) : null}
        {error ? (
          <p className="nc-pay__error" role="alert">
            {error}
          </p>
        ) : null}
        {pending?.orderId && !pending.paid && !busy ? (
          <button type="button" className="nc-pay__secondary" onClick={recheck}>
            Check payment status
          </button>
        ) : null}
      </div>

      <BookingFooterBar
        amount={total}
        summary={`${tickets} Ticket${tickets === 1 ? '' : 's'} · ${formatParkMoney(total)}`}
        ctaLabel={ctaLabel}
        disabled={busy || !(total > 0)}
        onCta={startPayment}
      />

      {editing === 'date' && holidays ? (
        <ParkCalendarPopup
          parkName={booking.parkName}
          holidays={holidays}
          initialDate={booking.bookingDate}
          onBack={() => setEditing('')}
          onApply={changeDate}
        />
      ) : null}
    </section>
  )
}
