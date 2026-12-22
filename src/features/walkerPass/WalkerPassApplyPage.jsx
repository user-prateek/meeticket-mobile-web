import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import meeticketLogo from '../../assets/brands/meeticket.png'
import uploadCloudIcon from '../../assets/icons/upload-cloud.png'
import busArt from './assets/bus-stop.png'
import {
  getWalkerPassBearerToken,
  getWalkerPassCustomerId,
  loadWalkerPassDetails,
  resolveWalkerParkId,
  submitWalkerPassApplication,
} from '../../api/walkerPass'
import { BackIcon } from '../../components/icons'
import { useAppNavigate } from '../../hooks/useAppNavigate'
import { useAppSession } from '../../hooks/useAppSession'
import { parseUserQuery } from '../../lib/userContext'
import './WalkerPassApplyPage.css'

const EMPTY_FORM = {
  fullName: '',
  fatherName: '',
  occupation: '',
  isd: '+91',
  mobile: '',
  email: '',
  dob: '',
  age: '',
  gender: '',
  city: '',
  address: '',
  aadhaar: '',
}

const CITIES = ['Hyderabad', 'Secunderabad', 'Warangal', 'Karimnagar', 'Nizamabad']
const MAX_UPLOAD_BYTES = 2 * 1024 * 1024

function PassCardIcon() {
  return (
    <svg
      className="wp-apply__summary-icon"
      width="40"
      height="40"
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
    >
      <rect width="40" height="40" rx="8" fill="#060496" />
      <rect x="7" y="10" width="26" height="20" rx="2.5" stroke="#fff" strokeWidth="2" />
      <circle cx="15" cy="18" r="3.2" fill="#fff" />
      <path d="M21.5 16.5h8M21.5 21.5H27" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

function ChevronDownIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <path
        d="M3.2 5.2 7 9l3.8-3.8"
        stroke="#666"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function IdCardIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3" y="5" width="18" height="14" rx="2" stroke="#060496" strokeWidth="1.6" />
      <circle cx="9" cy="11" r="2.2" stroke="#060496" strokeWidth="1.5" />
      <path d="M13.5 10h4.5M13.5 13.5H17" stroke="#060496" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}

function CameraIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M9 7.5 10.2 5.5h3.6L15 7.5h3.5A2.5 2.5 0 0 1 21 10v7.5A2.5 2.5 0 0 1 18.5 20h-13A2.5 2.5 0 0 1 3 17.5V10A2.5 2.5 0 0 1 5.5 7.5H9Z"
        stroke="#060496"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="13.5" r="3.2" stroke="#060496" strokeWidth="1.6" />
    </svg>
  )
}

function Field({
  id,
  label,
  value,
  onChange,
  type = 'text',
  className = '',
  trailing = null,
  ...inputProps
}) {
  return (
    <label className={`wp-apply__field ${className}`.trim()} htmlFor={id}>
      <span className="wp-apply__label">{label}</span>
      <span className="wp-apply__control">
        <input
          id={id}
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          {...inputProps}
        />
        {trailing}
      </span>
    </label>
  )
}

function ageFromDob(dob) {
  const raw = String(dob || '').trim()
  if (!raw) return ''
  const parsed = new Date(raw)
  if (Number.isNaN(parsed.getTime())) return ''
  const now = new Date()
  let age = now.getFullYear() - parsed.getFullYear()
  const m = now.getMonth() - parsed.getMonth()
  if (m < 0 || (m === 0 && now.getDate() < parsed.getDate())) age -= 1
  return age >= 0 && age < 130 ? String(age) : ''
}

function resolveMbt(user) {
  const fromSession = String(user?.metroBearerToken || getWalkerPassBearerToken() || '').trim()
  if (fromSession) return fromSession
  if (typeof window === 'undefined') return ''
  return String(parseUserQuery(window.location.search)?.metroBearerToken || '').trim()
}

function isAbortError(err) {
  return (
    err?.name === 'AbortError' ||
    err?.cause?.name === 'AbortError' ||
    /aborted/i.test(String(err?.message || ''))
  )
}

export function WalkerPassApplyPage() {
  const navigate = useAppNavigate()
  const { user } = useAppSession()
  const [params] = useSearchParams()
  const typeId = String(params.get('type') || '').trim()
  const parkId = resolveWalkerParkId(params)
  const mbt = resolveMbt(user)

  const [pass, setPass] = useState(null)
  const [form, setForm] = useState(() => ({
    ...EMPTY_FORM,
    fullName: String(user?.name || '').trim(),
    mobile: String(user?.mobile || '').trim(),
    email: String(user?.email || '').trim(),
  }))
  const [accepted, setAccepted] = useState(false)
  const [aadharFile, setAadharFile] = useState(null)
  const [selfieFile, setSelfieFile] = useState(null)
  const [paying, setPaying] = useState(false)
  const [error, setError] = useState('')
  const [loadError, setLoadError] = useState('')

  const set = (key) => (value) => setForm((prev) => ({ ...prev, [key]: value }))

  useEffect(() => {
    if (!typeId) return undefined
    const controller = new AbortController()
    loadWalkerPassDetails(typeId, parkId, { signal: controller.signal })
      .then((detail) => {
        setPass(detail)
        setLoadError('')
      })
      .catch((err) => {
        if (isAbortError(err)) return
        setLoadError(err?.message || 'Could not load selected pass')
      })
    return () => controller.abort()
  }, [typeId, parkId])

  const priceLabel = useMemo(() => pass?.price || '—', [pass])

  function onFilePick(kind, file) {
    setError('')
    if (!file) {
      if (kind === 'aadhar') setAadharFile(null)
      else setSelfieFile(null)
      return
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setError('File must be 2 MB or smaller')
      return
    }
    if (kind === 'aadhar') setAadharFile(file)
    else setSelfieFile(file)
  }

  async function onProceed() {
    if (!accepted || paying) return
    setError('')

    if (!mbt) {
      setError('Missing mbt — reopen with ?mbt=<token>')
      return
    }
    if (!getWalkerPassCustomerId()) {
      setError('Missing user_id — open with ?user_id=…&mbt=…')
      return
    }
    if (!pass) {
      setError(loadError || 'Pass type is missing')
      return
    }

    const required = [
      ['fullName', 'Full name'],
      ['fatherName', "Father / husband's name"],
      ['mobile', 'Mobile number'],
      ['dob', 'Date of birth'],
      ['age', 'Age'],
      ['gender', 'Gender'],
      ['occupation', 'Occupation'],
      ['city', 'City'],
      ['address', 'Residential address'],
      ['aadhaar', 'Aadhaar number'],
    ]
    for (const [key, label] of required) {
      if (!String(form[key] || '').trim()) {
        setError(`${label} is required`)
        return
      }
    }
    if (!/^\d{12}$/.test(String(form.aadhaar || '').replace(/\s/g, ''))) {
      setError('Aadhaar number must be 12 digits')
      return
    }
    if (!aadharFile) {
      setError('Upload Aadhaar card is required')
      return
    }
    if (!selfieFile) {
      setError('Capture selfie / upload photo is required')
      return
    }
    if (!(pass.amount > 0)) {
      setError('Pass amount is not available')
      return
    }

    setPaying(true)
    try {
      await submitWalkerPassApplication({
        parkId: pass.parkId || parkId,
        pass,
        form,
        userImage: selfieFile,
        idCardImage: aadharFile,
      })
      navigate('/walker-pass/payment')
    } catch (err) {
      setError(err?.message || 'Could not start payment')
    } finally {
      setPaying(false)
    }
  }

  return (
    <div className="wp-apply">
      <header className="wp-apply__header">
        <button
          type="button"
          className="wp-apply__back"
          onClick={() => navigate(-1)}
          aria-label="Go back"
        >
          <BackIcon size={22} />
        </button>
        <h1 className="wp-apply__title">Buy Walker&apos;s Pass</h1>
        <img className="wp-apply__logo" src={meeticketLogo} alt="MeeTicket" />
      </header>

      <div className="wp-apply__body">
        <section className="wp-apply__summary" aria-label="Selected pass">
          <div className="wp-apply__summary-copy">
            <PassCardIcon />
            <div>
              <p className="wp-apply__summary-name">{pass?.name || 'Walker’s Pass'}</p>
              <p className="wp-apply__summary-tag">For frequent walkers</p>
            </div>
          </div>
          <img className="wp-apply__summary-art" src={busArt} alt="" />
        </section>

        <form
          className="wp-apply__form"
          onSubmit={(e) => {
            e.preventDefault()
            onProceed()
          }}
        >
          <Field
            id="wp-fullName"
            label="Full Name"
            value={form.fullName}
            onChange={set('fullName')}
            placeholder="Enter full name"
            autoComplete="name"
            required
          />
          <Field
            id="wp-fatherName"
            label="Father / Husband's Name"
            value={form.fatherName}
            onChange={set('fatherName')}
            placeholder="Enter father / husband name"
            required
          />
          <Field
            id="wp-occupation"
            label="Occupation"
            value={form.occupation}
            onChange={set('occupation')}
            placeholder="Enter occupation"
            required
          />

          <div className="wp-apply__row">
            <Field
              id="wp-isd"
              label="ISD"
              value={form.isd}
              onChange={set('isd')}
              className="wp-apply__field--isd"
              trailing={<ChevronDownIcon />}
            />
            <Field
              id="wp-mobile"
              label="Mobile Number"
              value={form.mobile}
              onChange={set('mobile')}
              className="wp-apply__field--grow"
              type="tel"
              inputMode="numeric"
              maxLength={10}
              placeholder="10-digit mobile"
              autoComplete="tel"
            />
          </div>

          <Field
            id="wp-email"
            label="Email ID"
            value={form.email}
            onChange={set('email')}
            type="email"
            placeholder="name@example.com"
            autoComplete="email"
          />

          <Field
            id="wp-dob"
            label="Date of Birth"
            value={form.dob}
            onChange={(value) => {
              setForm((prev) => ({
                ...prev,
                dob: value,
                age: ageFromDob(value),
              }))
            }}
            type="date"
            className="wp-apply__field--date"
            max={new Date().toISOString().slice(0, 10)}
            onClick={(e) => {
              try {
                e.currentTarget.showPicker?.()
              } catch {
                /* unsupported / already open */
              }
            }}
          />

          <div className="wp-apply__row">
            <Field
              id="wp-age"
              label="Age"
              value={form.age}
              onChange={set('age')}
              className="wp-apply__field--half"
              inputMode="numeric"
              placeholder="Age"
            />
            <label className="wp-apply__field wp-apply__field--half" htmlFor="wp-gender">
              <span className="wp-apply__label">Select Gender</span>
              <span className="wp-apply__control wp-apply__control--select">
                <select
                  id="wp-gender"
                  value={form.gender}
                  onChange={(e) => set('gender')(e.target.value)}
                >
                  <option value="" disabled>
                    Select
                  </option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
                <ChevronDownIcon />
              </span>
            </label>
          </div>

          <label className="wp-apply__field" htmlFor="wp-city">
            <span className="wp-apply__label">Select City</span>
            <span className="wp-apply__control wp-apply__control--select">
              <select
                id="wp-city"
                value={form.city}
                onChange={(e) => set('city')(e.target.value)}
              >
                <option value="" disabled>
                  Select
                </option>
                {CITIES.map((city) => (
                  <option key={city} value={city}>
                    {city}
                  </option>
                ))}
              </select>
              <ChevronDownIcon />
            </span>
          </label>

          <label className="wp-apply__field wp-apply__field--area" htmlFor="wp-address">
            <span className="wp-apply__label">Residential Address</span>
            <span className="wp-apply__control">
              <textarea
                id="wp-address"
                value={form.address}
                onChange={(e) => set('address')(e.target.value)}
                rows={2}
                placeholder="House no, street, area, city"
                autoComplete="street-address"
              />
            </span>
          </label>

          <Field
            id="wp-aadhaar"
            label="Aadhaar Number"
            value={form.aadhaar}
            onChange={set('aadhaar')}
            inputMode="numeric"
            maxLength={12}
            placeholder="12-digit Aadhaar"
          />

          <label className="wp-apply__photo">
            <input
              type="file"
              accept="image/*,.pdf"
              onChange={(e) => onFilePick('aadhar', e.target.files?.[0] || null)}
            />
            <IdCardIcon />
            <span className="wp-apply__photo-copy">
              <span className="wp-apply__photo-title">
                {aadharFile ? aadharFile.name : 'Upload Aadhar Card'}
              </span>
              <span className="wp-apply__photo-hint">JPG, PNG, PDF (Max 2 MB)</span>
            </span>
            <img className="wp-apply__upload-icon" src={uploadCloudIcon} alt="" />
          </label>

          <label className="wp-apply__photo">
            <input
              type="file"
              accept="image/*"
              capture="user"
              onChange={(e) => onFilePick('selfie', e.target.files?.[0] || null)}
            />
            <CameraIcon />
            <span className="wp-apply__photo-copy">
              <span className="wp-apply__photo-title">
                {selfieFile ? selfieFile.name : 'Capture Selfie / Upload Photo'}
              </span>
              <span className="wp-apply__photo-hint">JPG, PNG (Max 2 MB) — required</span>
            </span>
            <img className="wp-apply__upload-icon" src={uploadCloudIcon} alt="" />
          </label>

          {loadError ? (
            <p className="wp-apply__error" role="alert">
              {loadError}
            </p>
          ) : null}
          {error ? (
            <p className="wp-apply__error" role="alert">
              {error}
            </p>
          ) : null}
        </form>
      </div>

      <footer className="wp-apply__footer">
        <label className="wp-apply__terms">
          <input
            type="checkbox"
            checked={accepted}
            onChange={(e) => setAccepted(e.target.checked)}
          />
          <span className="wp-apply__terms-box" aria-hidden="true">
            {accepted ? (
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
                <path
                  d="M6 12.5 10 16.5 18 8"
                  stroke="#fff"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            ) : null}
          </span>
          <span className="wp-apply__terms-copy">I Accept the Terms &amp; Conditions</span>
        </label>

        <div className="wp-apply__pay-bar">
          <div className="wp-apply__total">
            <span className="wp-apply__total-label">Total Price</span>
            <span className="wp-apply__total-value">{priceLabel}</span>
          </div>
          <button
            type="button"
            className="wp-apply__cta"
            disabled={!accepted || paying || !pass}
            onClick={onProceed}
          >
            {paying ? 'Processing…' : 'Proceed To Pay'}
          </button>
        </div>
      </footer>
    </div>
  )
}
