import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { fetchCountries, fetchStates } from '../features/deccanwood/api/booking'
import { BookingFooterBar } from '../features/deccanwood/components/BookingFooterBar'
import { ForestAppBar } from '../features/deccanwood/components/ForestAppBar'
import '../features/deccanwood/components/deccanwoodShared.css'
import {
  computePriceBreakdown,
  loadBookingState,
  saveBookingState,
} from '../features/deccanwood/lib/bookingState'
import './ForestContactPage.css'

const MOBILE_RE = /^[6-9]\d{9}$/

export function ForestContactPage() {
  const navigate = useNavigate()
  const booking = loadBookingState()
  const [countries, setCountries] = useState([])
  const [states, setStates] = useState([])
  const [contact, setContact] = useState(() => ({
    firstName: booking.contact?.firstName || '',
    lastName: booking.contact?.lastName || '',
    mobile: booking.contact?.mobile || '',
    email: booking.contact?.email || '',
    country: booking.contact?.country || '',
    countryId: booking.contact?.countryId || '',
    state: booking.contact?.state || '',
    stateId: booking.contact?.stateId || '',
    town: booking.contact?.town || '',
    address: booking.contact?.address || '',
    pincode: booking.contact?.pincode || '',
    aadhaar: booking.contact?.aadhaar || '',
    message: booking.contact?.message || '',
  }))
  const [error, setError] = useState('')

  const breakdown = computePriceBreakdown(booking)

  useEffect(() => {
    let ignore = false
    fetchCountries()
      .then((rows) => {
        if (ignore) return
        setCountries(rows)
        setContact((current) => {
          if (current.countryId) return current
          const india = rows.find((row) => /india/i.test(row.countryName || ''))
          const picked = india || rows[0]
          if (!picked) return current
          return {
            ...current,
            countryId: picked.countryId,
            country: picked.countryName || '',
          }
        })
      })
      .catch((err) => {
        if (!ignore) setError(err?.message || 'Could not load countries')
      })
    return () => {
      ignore = true
    }
  }, [])

  useEffect(() => {
    if (!contact.countryId) {
      setStates([])
      return undefined
    }
    let ignore = false
    fetchStates(contact.countryId)
      .then((rows) => {
        if (!ignore) setStates(rows)
      })
      .catch((err) => {
        if (!ignore) setError(err?.message || 'Could not load states')
      })
    return () => {
      ignore = true
    }
  }, [contact.countryId])

  function patch(field, value) {
    setContact((current) => ({ ...current, [field]: value }))
  }

  function onCountry(countryId) {
    const picked = countries.find((row) => String(row.countryId) === String(countryId))
    setContact((current) => ({
      ...current,
      countryId: picked?.countryId ?? '',
      country: picked?.countryName || '',
      stateId: '',
      state: '',
    }))
  }

  function onState(stateId) {
    const picked = states.find((row) => String(row.stateId) === String(stateId))
    setContact((current) => ({
      ...current,
      stateId: picked?.stateId ?? '',
      state: picked?.stateName || '',
    }))
  }

  function goBack() {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      navigate(-1)
      return
    }
    navigate('/deccanwood-view/packages')
  }

  function proceed() {
    if (!String(contact.firstName || '').trim() || !String(contact.lastName || '').trim()) {
      setError('Enter your first and last name.')
      return
    }
    if (!MOBILE_RE.test(String(contact.mobile || '').trim())) {
      setError('Enter a 10-digit mobile number starting with 6, 7, 8, or 9.')
      return
    }
    if (!String(contact.email || '').trim() || !String(contact.email).includes('@')) {
      setError('Enter a valid email.')
      return
    }
    if (!contact.countryId || !contact.stateId) {
      setError('Select a country and state.')
      return
    }
    if (!String(contact.town || '').trim() || !String(contact.address || '').trim()) {
      setError('Enter town and address.')
      return
    }
    if (!/^\d{6}$/.test(String(contact.pincode || '').trim())) {
      setError('Enter a 6-digit pincode.')
      return
    }
    const aadhaar = String(contact.aadhaar || '').replace(/\D/g, '')
    if (aadhaar && !/^\d{12}$/.test(aadhaar)) {
      setError('Aadhaar must be 12 digits.')
      return
    }
    setError('')
    saveBookingState({ contact: { ...contact, aadhaar } })
    navigate('/deccanwood-view/payment')
  }

  return (
    <section className="dw-contact">
      <ForestAppBar title="Contact Details" onBack={goBack} />

      <form
        className="dw-contact__form"
        onSubmit={(event) => {
          event.preventDefault()
          proceed()
        }}
      >
        <div className="dw-contact__row">
          <label className="dw-contact__field">
            <span>
              First Name <em>*</em>
            </span>
            <input value={contact.firstName} onChange={(e) => patch('firstName', e.target.value)} />
          </label>
          <label className="dw-contact__field">
            <span>
              Last Name <em>*</em>
            </span>
            <input value={contact.lastName} onChange={(e) => patch('lastName', e.target.value)} />
          </label>
        </div>

        <label className="dw-contact__field">
          <span>
            Mobile <em>*</em>
          </span>
          <input
            inputMode="numeric"
            value={contact.mobile}
            onChange={(e) => patch('mobile', e.target.value.replace(/\D/g, '').slice(0, 10))}
          />
        </label>

        <label className="dw-contact__field">
          <span>
            Email Id <em>*</em>
          </span>
          <input type="email" value={contact.email} onChange={(e) => patch('email', e.target.value)} />
        </label>

        <div className="dw-contact__row">
          <label className="dw-contact__field">
            <span>
              Select Country <em>*</em>
            </span>
            <select value={String(contact.countryId ?? '')} onChange={(e) => onCountry(e.target.value)}>
              <option value="">Select</option>
              {countries.map((row) => (
                <option key={row.countryId} value={String(row.countryId)}>
                  {row.countryName}
                </option>
              ))}
            </select>
          </label>
          <label className="dw-contact__field">
            <span>
              State <em>*</em>
            </span>
            <select value={String(contact.stateId ?? '')} onChange={(e) => onState(e.target.value)}>
              <option value="">Select</option>
              {states.map((row) => (
                <option key={row.stateId} value={String(row.stateId)}>
                  {row.stateName}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="dw-contact__field">
          <span>
            Town <em>*</em>
          </span>
          <input value={contact.town} onChange={(e) => patch('town', e.target.value)} />
        </label>

        <label className="dw-contact__field">
          <span>
            Address <em>*</em>
          </span>
          <input value={contact.address} onChange={(e) => patch('address', e.target.value)} />
        </label>

        <label className="dw-contact__field">
          <span>
            Pincode <em>*</em>
          </span>
          <input
            inputMode="numeric"
            value={contact.pincode}
            onChange={(e) => patch('pincode', e.target.value.replace(/\D/g, '').slice(0, 6))}
          />
        </label>

        <label className="dw-contact__field">
          <span>Aadhaar Number</span>
          <input
            inputMode="numeric"
            value={contact.aadhaar}
            onChange={(e) => patch('aadhaar', e.target.value.replace(/\D/g, '').slice(0, 12))}
            placeholder="Optional, 12 digits"
          />
        </label>

        <label className="dw-contact__field">
          <span>Message if any (optional)</span>
          <input
            value={contact.message}
            onChange={(e) => patch('message', e.target.value)}
            placeholder="Any Special Request ?"
          />
        </label>

        {error ? <p className="dw-contact__error">{error}</p> : null}
      </form>

      <BookingFooterBar
        amount={breakdown.totalAmount}
        summary={breakdown.summaryLabel}
        onCta={proceed}
      />
    </section>
  )
}
