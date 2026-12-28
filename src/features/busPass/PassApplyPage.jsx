import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useSetAtom } from 'jotai'
import meeticketLogo from '../../assets/brands/meeticket.png'
import uploadCloudIcon from '../../assets/icons/upload-cloud.png'
import busArt from '../walkerPass/assets/bus-stop.png'
import {
  dataUrlToFile,
  fetchPassAmount,
  fileToDataUrl,
  getBusPassBearerToken,
  pickPassSubTypeByAgeGender,
  readBusPassApplicationDraft,
  readSelectedPass,
  rememberBusPassApplicationDraft,
} from '../../api/busPass'
import { isJpegOrPngDataUrl, isJpegOrPngFile, preparePassPhoto } from '../../lib/compressImage'
import { showAlertAtom } from '../../store/alert'
import { BackIcon } from '../../components/icons'
import { useAppNavigate } from '../../hooks/useAppNavigate'
import { useAppSession } from '../../hooks/useAppSession'
import { PassSelfieCamera } from './PassSelfieCamera'
import './PassApplyPage.css'

const MAX_PHOTO_BYTES = 2 * 1024 * 1024

const EMPTY_FORM = {
  fullName: '',
  fatherName: '',
  isd: '+91',
  mobile: '',
  email: '',
  dob: '',
  age: '',
  gender: 'Male',
  address: '',
  pincode: '',
  aadhar: '',
}

function PassCardIcon() {
  return (
    <svg
      className="bp-apply__summary-icon"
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
  required = false,
  ...inputProps
}) {
  return (
    <label className={`bp-apply__field ${className}`.trim()} htmlFor={id}>
      <span className="bp-apply__label">
        {label}
        {required ? (
          <span className="bp-apply__req" aria-hidden="true">
            *
          </span>
        ) : null}
      </span>
      <span className="bp-apply__control">
        <input
          id={id}
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          required={required}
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

export function PassApplyPage() {
  const navigate = useAppNavigate()
  const { user } = useAppSession()
  const showAlert = useSetAtom(showAlertAtom)
  const [params] = useSearchParams()
  const passTypeId = String(params.get('type') || '').trim()
  const selected = useMemo(() => readSelectedPass(passTypeId), [passTypeId])
  const cameraInputRef = useRef(null)
  const uploadInputRef = useRef(null)

  const draft = useMemo(() => readBusPassApplicationDraft(passTypeId), [passTypeId])
  const [form, setForm] = useState(() => ({
    ...EMPTY_FORM,
    ...(draft?.form || {}),
    mobile: String(draft?.form?.mobile || user?.mobile || '').trim(),
  }))
  const [photoFile, setPhotoFile] = useState(() => {
    if (!isJpegOrPngDataUrl(draft?.photoDataUrl)) return null
    try {
      const restored = dataUrlToFile(draft.photoDataUrl, draft.photoName || 'photo.jpg')
      return isJpegOrPngFile(restored) ? restored : null
    } catch {
      return null
    }
  })
  const [photoPreview, setPhotoPreview] = useState('')
  const [photoBusy, setPhotoBusy] = useState(false)
  const [cameraOpen, setCameraOpen] = useState(false)
  const [accepted, setAccepted] = useState(Boolean(draft?.accepted))
  const [subTypes, setSubTypes] = useState([])
  const [flatTotalLabel, setFlatTotalLabel] = useState('—')
  const [flatPayAmount, setFlatPayAmount] = useState(0)

  function showError(message) {
    showAlert({ msg: message, error: true })
  }

  const set = (key) => (value) => setForm((prev) => ({ ...prev, [key]: value }))

  const selectedQuota = useMemo(() => {
    if (!subTypes.length) return null
    return pickPassSubTypeByAgeGender(subTypes, {
      age: form.age,
      gender: form.gender,
    })
  }, [subTypes, form.age, form.gender])

  const payAmount = subTypes.length ? selectedQuota?.price || 0 : flatPayAmount
  const totalLabel = subTypes.length
    ? selectedQuota
      ? selectedQuota.priceLabel || `₹${selectedQuota.price.toLocaleString('en-IN')}`
      : '—'
    : flatTotalLabel

  useEffect(() => {
    if (!photoFile) {
      setPhotoPreview('')
      return undefined
    }
    const url = URL.createObjectURL(photoFile)
    setPhotoPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [photoFile])

  useEffect(() => {
    if (!passTypeId || !getBusPassBearerToken()) return undefined
    const controller = new AbortController()
    fetchPassAmount(passTypeId, { signal: controller.signal })
      .then((amount) => {
        const types = Array.isArray(amount.subTypes)
          ? amount.subTypes.filter((row) => row.price > 0)
          : []
        setSubTypes(types)
        if (!types.length) {
          setFlatTotalLabel(amount.totalAmountLabel || amount.passAmountLabel || '—')
          setFlatPayAmount(amount.totalAmount || amount.passAmount || 0)
        }
      })
      .catch((err) => {
        if (err?.name === 'AbortError') return
        showError(err?.message || 'Could not load pass amount')
      })
    return () => controller.abort()
  }, [passTypeId])

  function showPhotoError(message) {
    setPhotoFile(null)
    showError(message)
  }

  async function onPhotoPick(file, input) {
    if (input) input.value = ''
    if (!file) {
      setPhotoFile(null)
      return
    }

    setPhotoBusy(true)
    try {
      const prepared = await preparePassPhoto(file, MAX_PHOTO_BYTES)
      setPhotoFile(prepared)
    } catch (err) {
      showPhotoError(err?.message || 'Could not use this photo. Please try another image.')
    } finally {
      setPhotoBusy(false)
    }
  }

  function openCamera() {
    if (photoBusy) return
    if (navigator.mediaDevices?.getUserMedia) {
      setCameraOpen(true)
      return
    }
    cameraInputRef.current?.click()
  }

  const onCameraUnavailable = useCallback(
    (message) => {
      setCameraOpen(false)
      showAlert({ msg: message, error: true })
    },
    [showAlert],
  )

  async function onContinue() {
    if (!accepted || photoBusy) return

    const required = [
      ['fullName', 'Full name'],
      ['fatherName', "Father / husband's name"],
      ['mobile', 'Mobile number'],
      ['dob', 'Date of birth'],
      ['age', 'Age'],
      ['gender', 'Gender'],
      ['address', 'Address'],
      ['pincode', 'Pin code'],
    ]
    for (const [key, label] of required) {
      if (!String(form[key] || '').trim()) {
        showError(`${label} is required`)
        return
      }
    }
    if (!photoFile || !isJpegOrPngFile(photoFile)) {
      showError('Capture selfie / upload photo is required')
      return
    }
    if (photoFile.size > MAX_PHOTO_BYTES) {
      showError('Photo is still larger than 2 MB after compression. Please choose a smaller photo.')
      return
    }
    const aadhar = String(form.aadhar || '').replace(/\s/g, '')
    if (aadhar && !/^\d{12}$/.test(aadhar)) {
      showError('Aadhaar number must be 12 digits')
      return
    }
    if (!passTypeId) {
      showError('Pass type is missing')
      return
    }
    if (!(payAmount > 0)) {
      showError('Pass amount is not available yet')
      return
    }

    try {
      const photoDataUrl = await fileToDataUrl(photoFile)
      if (!isJpegOrPngDataUrl(photoDataUrl)) {
        showError('Please upload a JPG or PNG photo.')
        return
      }
      rememberBusPassApplicationDraft({
        passTypeId,
        passTypeName: selected?.name || '',
        passSubTypeId: selectedQuota?.id || '',
        passSubTypeName: selectedQuota?.name || '',
        amount: payAmount,
        totalLabel,
        form,
        photoDataUrl,
        photoName: photoFile.name || 'photo.jpg',
        accepted: true,
      })
      navigate(`/bus-pass/summary?type=${encodeURIComponent(passTypeId)}`)
    } catch (err) {
      showError(err?.message || 'Could not save application details')
    }
  }

  return (
    <div className="bp-apply">
      <header className="bp-apply__header">
        <button
          type="button"
          className="bp-apply__back"
          onClick={() => navigate(-1)}
          aria-label="Go back"
        >
          <BackIcon size={22} />
        </button>
        <h1 className="bp-apply__title">Buy Bus Pass</h1>
        <img className="bp-apply__logo" src={meeticketLogo} alt="MeeTicket" />
      </header>

      <div className="bp-apply__body">
        <section className="bp-apply__summary" aria-label="Selected pass">
          <div className="bp-apply__summary-copy">
            <PassCardIcon />
            <div>
              <p className="bp-apply__summary-name">
                {selected?.name || 'Bus Pass'}
              </p>
              <p className="bp-apply__summary-tag">For bus travellers</p>
            </div>
          </div>
          <img className="bp-apply__summary-art" src={busArt} alt="" />
        </section>

        <form
          className="bp-apply__form"
          onSubmit={(e) => {
            e.preventDefault()
            onContinue()
          }}
        >
          <Field
            id="fullName"
            label="Full Name"
            value={form.fullName}
            onChange={set('fullName')}
            placeholder="Enter full name"
            autoComplete="name"
            required
          />
          <Field
            id="fatherName"
            label="Father / Husband's Name"
            value={form.fatherName}
            onChange={set('fatherName')}
            placeholder="Enter father / husband name"
            required
          />

          <div className="bp-apply__row">
            <Field
              id="isd"
              label="ISD"
              value={form.isd}
              onChange={set('isd')}
              className="bp-apply__field--isd"
              trailing={<ChevronDownIcon />}
            />
            <Field
              id="mobile"
              label="Mobile Number"
              value={form.mobile}
              onChange={set('mobile')}
              type="tel"
              inputMode="numeric"
              maxLength={10}
              placeholder="10-digit mobile"
              className="bp-apply__field--grow"
              autoComplete="tel"
              required
            />
          </div>

          <Field
            id="email"
            label="Email ID"
            value={form.email}
            onChange={set('email')}
            type="email"
            placeholder="name@example.com"
            autoComplete="email"
          />

          <Field
            id="dob"
            label="Date of Birth"
            value={form.dob}
            onChange={(value) => {
              setForm((prev) => ({
                ...prev,
                dob: value,
                age: ageFromDob(value) || prev.age,
              }))
            }}
            type="date"
            className="bp-apply__field--date"
            max={new Date().toISOString().slice(0, 10)}
            onClick={(e) => {
              try {
                e.currentTarget.showPicker?.()
              } catch {
                /* unsupported / already open */
              }
            }}
            required
          />

          <div className="bp-apply__row">
            <Field
              id="age"
              label="Age"
              value={form.age}
              onChange={set('age')}
              inputMode="numeric"
              placeholder="Age"
              className="bp-apply__field--half"
              required
            />
            <label className="bp-apply__field bp-apply__field--half" htmlFor="gender">
              <span className="bp-apply__label">
                Gender
                <span className="bp-apply__req" aria-hidden="true">
                  *
                </span>
              </span>
              <span className="bp-apply__control bp-apply__control--select">
                <select
                  id="gender"
                  value={form.gender}
                  onChange={(e) => set('gender')(e.target.value)}
                  required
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

          <label className="bp-apply__field bp-apply__field--area" htmlFor="address">
            <span className="bp-apply__label">
              Applicant Address
              <span className="bp-apply__req" aria-hidden="true">
                *
              </span>
            </span>
            <span className="bp-apply__control">
              <textarea
                id="address"
                rows={2}
                value={form.address}
                onChange={(e) => set('address')(e.target.value)}
                placeholder="House no, street, area, city"
                autoComplete="street-address"
                required
              />
            </span>
          </label>

          <Field
            id="pincode"
            label="Pin code"
            value={form.pincode}
            onChange={set('pincode')}
            inputMode="numeric"
            maxLength={6}
            placeholder="6-digit pin code"
            required
          />
          <Field
            id="aadhar"
            label="Aadhar Number"
            value={form.aadhar}
            onChange={set('aadhar')}
            inputMode="numeric"
            maxLength={12}
            placeholder="12-digit Aadhaar (optional)"
          />

          <div className="bp-apply__photo">
            <CameraIcon />
            <span className="bp-apply__photo-copy">
              <span className="bp-apply__photo-title">
                {photoBusy ? 'Preparing photo…' : photoFile ? photoFile.name : 'Capture Selfie / Upload Photo'}
                {!photoFile && !photoBusy ? (
                  <span className="bp-apply__req" aria-hidden="true">
                    *
                  </span>
                ) : null}
              </span>
              <span className="bp-apply__photo-hint">
                JPG or PNG only. Photos over 2 MB are compressed automatically.
              </span>
              {photoPreview ? (
                <img className="bp-apply__photo-preview" src={photoPreview} alt="Selected selfie" />
              ) : null}
              <span className="bp-apply__photo-actions">
                <button
                  type="button"
                  className="bp-apply__photo-btn"
                  disabled={photoBusy}
                  onClick={openCamera}
                >
                  Camera
                </button>
                <button
                  type="button"
                  className="bp-apply__photo-btn bp-apply__photo-btn--ghost"
                  disabled={photoBusy}
                  onClick={() => uploadInputRef.current?.click()}
                >
                  Upload
                </button>
              </span>
            </span>
            <img className="bp-apply__upload-icon" src={uploadCloudIcon} alt="" />
            <input
              ref={cameraInputRef}
              className="bp-apply__photo-input"
              type="file"
              accept="image/*"
              capture="user"
              onChange={(e) => onPhotoPick(e.target.files?.[0] || null, e.target)}
            />
            <input
              ref={uploadInputRef}
              className="bp-apply__photo-input"
              type="file"
              accept="image/jpeg,image/png,.jpg,.jpeg,.png"
              onChange={(e) => onPhotoPick(e.target.files?.[0] || null, e.target)}
            />
          </div>
        </form>
      </div>

      <footer className="bp-apply__footer">
        <label className="bp-apply__terms">
          <input
            type="checkbox"
            checked={accepted}
            onChange={(e) => setAccepted(e.target.checked)}
          />
          <span className="bp-apply__terms-box" aria-hidden="true">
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
          <span className="bp-apply__terms-copy">I Accept the Terms &amp; Conditions</span>
        </label>

        <div className="bp-apply__pay-bar">
          <div className="bp-apply__total">
            <span className="bp-apply__total-label">Total Price</span>
            <span className="bp-apply__total-value">{totalLabel}</span>
          </div>
          <button
            type="button"
            className="bp-apply__cta"
            disabled={!accepted || photoBusy}
            onClick={onContinue}
          >
            Continue
          </button>
        </div>
      </footer>

      {cameraOpen ? (
        <PassSelfieCamera
          open
          onCapture={(file) => {
            setCameraOpen(false)
            onPhotoPick(file)
          }}
          onCancel={() => setCameraOpen(false)}
          onUnavailable={onCameraUnavailable}
        />
      ) : null}
    </div>
  )
}
