import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useSetAtom } from 'jotai'
import meeticketLogo from '../../assets/brands/meeticket.png'
import {
  dataUrlToFile,
  initiatePassPayment,
  readBusPassApplicationDraft,
  readSelectedPass,
  rememberPendingBusPassPayment,
} from '../../api/busPass'
import { resolveEntryUserId } from '../../lib/userContext'
import { showAlertAtom } from '../../store/alert'
import { BackIcon } from '../../components/icons'
import { useAppNavigate } from '../../hooks/useAppNavigate'
import './PassSummaryPage.css'

function formatDob(dob) {
  const raw = String(dob || '').trim()
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw)
  if (!match) return raw || '—'
  return `${match[3]}-${match[2]}-${match[1]}`
}

function displayValue(value) {
  const text = String(value || '').trim()
  return text || '—'
}

function DetailRow({ label, value }) {
  return (
    <div className="bp-review__row">
      <p className="bp-review__label">{label}</p>
      <p className="bp-review__value">{displayValue(value)}</p>
    </div>
  )
}

export function PassSummaryPage() {
  const navigate = useAppNavigate()
  const showAlert = useSetAtom(showAlertAtom)
  const [params] = useSearchParams()
  const passTypeId = String(params.get('type') || '').trim()
  const draft = useMemo(() => readBusPassApplicationDraft(passTypeId), [passTypeId])
  const selected = useMemo(() => readSelectedPass(passTypeId), [passTypeId])
  const [paying, setPaying] = useState(false)

  const form = draft?.form || {}
  const photoUrl = String(draft?.photoDataUrl || '').trim()
  const photoIsImage = photoUrl.startsWith('data:image/')
  const passName = String(draft?.passTypeName || selected?.name || 'Bus Pass').trim()
  const totalLabel = String(draft?.totalLabel || '').trim() || '—'

  function goBack() {
    navigate(`/bus-pass/apply?type=${encodeURIComponent(passTypeId)}`)
  }

  async function onProceedToPay() {
    if (paying) return
    if (!draft?.form || !draft?.photoDataUrl) {
      showAlert({ msg: 'Application details are missing. Go back and fill the form again.', error: true })
      return
    }
    if (!(Number(draft.amount) > 0)) {
      showAlert({ msg: 'Pass amount is not available yet', error: true })
      return
    }

    setPaying(true)
    try {
      const photoFile = dataUrlToFile(draft.photoDataUrl, draft.photoName || 'photo.jpg')
      const result = await initiatePassPayment({
        passTypeId,
        passTypeName: passName,
        amount: draft.amount,
        form: draft.form,
        photoFile,
      })
      rememberPendingBusPassPayment({
        passTypeId,
        passTypeName: passName,
        passSubTypeId: draft.passSubTypeId || '',
        passSubTypeName: draft.passSubTypeName || '',
        amount: result.amount || String(draft.amount),
        txnAmount: result.txnAmount || String(draft.amount),
        orderId: result.orderId,
        mid: result.mid,
        txnToken: result.txnToken,
        tokenType: result.tokenType,
        checkoutJsUrl: result.checkoutJsUrl,
        callbackUrl: result.callbackUrl,
        form: draft.form,
        profileImgUrl: result.profileImgUrl,
        userId: resolveEntryUserId(),
        isRenewal: false,
      })
      navigate(`/bus-pass/payment?type=${encodeURIComponent(passTypeId)}`)
    } catch (err) {
      showAlert({ msg: err?.message || 'Could not start payment', error: true })
    } finally {
      setPaying(false)
    }
  }

  if (!draft?.form) {
    return (
      <div className="bp-review">
        <header className="bp-review__header">
          <button type="button" className="bp-review__back" onClick={goBack} aria-label="Go back">
            <BackIcon size={22} />
          </button>
          <h1 className="bp-review__title">View Details</h1>
          <img className="bp-review__logo" src={meeticketLogo} alt="MeeTicket" />
        </header>
        <div className="bp-review__body">
          <p className="bp-review__empty">Application details are missing. Go back and fill the form again.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="bp-review">
      <header className="bp-review__header">
        <button type="button" className="bp-review__back" onClick={goBack} aria-label="Go back">
          <BackIcon size={22} />
        </button>
        <h1 className="bp-review__title">View Details</h1>
        <img className="bp-review__logo" src={meeticketLogo} alt="MeeTicket" />
      </header>

      <div className="bp-review__body">
        <section className="bp-review__card">
          <p className="bp-review__label">Pass Type</p>
          <p className="bp-review__pass-name">{passName}</p>
        </section>

        <section className="bp-review__card">
          <h2 className="bp-review__section">Personal Information</h2>
          <div className="bp-review__personal">
            <div className="bp-review__personal-copy">
              <DetailRow label="Full Name" value={form.fullName} />
              <DetailRow label="Father/Husband's Name" value={form.fatherName} />
              <DetailRow label="Date of Birth" value={formatDob(form.dob)} />
              <DetailRow label="Age" value={form.age} />
              <DetailRow label="Gender" value={form.gender} />
            </div>
            <div className="bp-review__photo-wrap">
              <p className="bp-review__photo-label">Selfie Photo</p>
              {photoIsImage ? (
                <img className="bp-review__photo" src={photoUrl} alt="Applicant selfie" />
              ) : (
                <p className="bp-review__photo-file">{draft.photoName || 'Uploaded file'}</p>
              )}
            </div>
          </div>
        </section>

        <section className="bp-review__card">
          <h2 className="bp-review__section">Contact Information</h2>
          <DetailRow
            label="Mobile Number"
            value={`${form.isd || '+91'} ${form.mobile || ''}`.trim()}
          />
          <DetailRow label="Email ID" value={form.email} />
          <DetailRow label="Applicant Address" value={form.address} />
          <DetailRow label="Pin code" value={form.pincode} />
          {form.aadhar ? <DetailRow label="Aadhaar Number" value={form.aadhar} /> : null}
        </section>
      </div>

      <footer className="bp-review__footer">
        <div className="bp-review__pay-bar">
          <div className="bp-review__total">
            <span className="bp-review__total-label">Total Price</span>
            <span className="bp-review__total-value">{totalLabel}</span>
          </div>
          <button
            type="button"
            className="bp-review__cta"
            disabled={paying}
            onClick={onProceedToPay}
          >
            {paying ? 'Starting payment…' : 'Proceed To Pay'}
          </button>
        </div>
      </footer>
    </div>
  )
}
