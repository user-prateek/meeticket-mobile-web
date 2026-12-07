import { useEffect, useMemo, useState } from 'react'
import QRCode from 'react-qr-code'
import { useSearchParams } from 'react-router-dom'
import meeticketLogo from '../../assets/brands/meeticket.png'
import tgsrtcLogo from '../../assets/brands/tgsrtc.png'
import {
  loadBusPassSuccessByOrder,
  readIssuedBusPass,
} from '../../api/busPass'
import { BackIcon } from '../../components/icons'
import { useAppNavigate } from '../../hooks/useAppNavigate'
import { useAppSession } from '../../hooks/useAppSession'
import './PassSuccessPage.css'

function formatInr(amount) {
  const n = Number(String(amount ?? '').replace(/,/g, ''))
  if (!Number.isFinite(n) || n < 0) return '—'
  return `₹${n.toLocaleString('en-IN')}`
}

function formatClock(date) {
  return date.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })
}

function formatDisplayDate(value) {
  const raw = String(value || '').trim()
  if (!raw || raw === '—') {
    return new Date()
      .toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
      .replace(/ /g, '-')
  }
  const parsed = Date.parse(raw)
  if (!Number.isNaN(parsed)) {
    return new Date(parsed)
      .toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
      .replace(/ /g, '-')
  }
  return raw
}

function ClockIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="8.5" stroke="#666" strokeWidth="1.8" />
      <path d="M12 8v4.5l3 1.8" stroke="#666" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}

function SunIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="4" fill="#F5A623" />
      <path
        d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.1 5.1l1.6 1.6M17.3 17.3l1.6 1.6M18.9 5.1l-1.6 1.6M6.7 17.3l-1.6 1.6"
        stroke="#F5A623"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  )
}

function CalendarMiniIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3" y="5" width="18" height="16" rx="2" stroke="#88E4BA" strokeWidth="1.6" />
      <path d="M3 10h18M8 3v4M16 3v4" stroke="#88E4BA" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}

function toNumber(value) {
  const n = Number(String(value ?? '').replace(/,/g, ''))
  return Number.isFinite(n) ? n : 0
}

function fareLinesFromPass(pass, totalFallback = 0) {
  const raw = pass?.raw && typeof pass.raw === 'object' ? pass.raw : {}
  const base = toNumber(
    raw.baseFare ?? raw.passAmount ?? raw.pass_amount ?? raw.PassAmount ?? pass?.amount,
  )
  const service = toNumber(
    raw.serviceCharge ?? raw.service_charge ?? raw.idCharges ?? raw.IdCharges ?? 0,
  )
  const late = toNumber(raw.lateSurcharge ?? raw.late_surcharge ?? raw.LateSurchargeFee ?? 0)
  const total = toNumber(
    raw.totalAmount ?? raw.total_amount ?? pass?.amount ?? totalFallback,
  )
  const serviceName = String(
    raw.serviceName || raw.passTypeName || pass?.name || 'Bus Pass',
  ).trim()

  return {
    lines: [
      {
        label: `Base Fare (${serviceName})`,
        amount: base > 0 ? base : Math.max(total - service - late, 0),
      },
      { label: 'Service Charge', amount: service },
      { label: 'Late Surcharge Fee', amount: late },
    ],
    total: total > 0 ? total : base + service + late,
  }
}

export function PassSuccessPage() {
  const navigate = useAppNavigate()
  const { user } = useAppSession()
  const [params] = useSearchParams()
  const orderId = String(params.get('order') || '').trim()

  const cachedIssued = useMemo(() => {
    const issued = readIssuedBusPass()
    if (!issued) return null
    if (orderId && String(issued.orderId || '') !== orderId) return null
    return issued
  }, [orderId])

  const passIdHint = String(cachedIssued?.passId || '').trim()

  const [loadState, setLoadState] = useState(() => (orderId ? 'loading' : 'missing'))
  const [error, setError] = useState('')
  const [payload, setPayload] = useState(null)
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(id)
  }, [])

  useEffect(() => {
    if (!orderId) {
      setLoadState('missing')
      setError('Missing order id — open as /bus-pass/success?order=…')
      return undefined
    }

    let stop = false
    const controller = new AbortController()

    const pull = () => {
      loadBusPassSuccessByOrder(orderId, {
        signal: controller.signal,
        passIdHint,
      })
        .then((data) => {
          if (stop) return
          setPayload(data)
          if (data?.pass) {
            setLoadState('ready')
            setError('')
          } else {
            setLoadState('loading')
          }
        })
        .catch((err) => {
          if (stop || err?.name === 'AbortError') return
          setError(err?.message || 'Could not load pass for this order')
          setLoadState('error')
        })
    }

    setLoadState('loading')
    pull()
    const id = window.setInterval(pull, 4000)
    const timeout = window.setTimeout(() => {
      window.clearInterval(id)
      if (!stop) setLoadState((prev) => (prev === 'loading' ? 'ready' : prev))
    }, 24000)

    return () => {
      stop = true
      controller.abort()
      window.clearInterval(id)
      window.clearTimeout(timeout)
    }
  }, [orderId, passIdHint])

  const pass = payload?.pass || null
  const mobile =
    pass?.mobile ||
    cachedIssued?.form?.mobile ||
    user?.mobile ||
    '—'
  const holderName =
    pass?.holderName || cachedIssued?.form?.fullName || user?.name || 'Pass Holder'
  const age = pass?.age || cachedIssued?.form?.age || '—'
  const gender = pass?.gender || cachedIssued?.form?.gender || '—'
  const address = pass?.address || cachedIssued?.form?.address || '—'
  const passName = pass?.name || cachedIssued?.passTypeName || 'Bus Pass'
  const passIdNo = pass?.idNo || pass?.applicationNo || pass?.id || '—'
  const ticketNo = pass?.ticketNo || '—'
  const issuedOn = formatDisplayDate(pass?.issuedOn || cachedIssued?.at)
  const validFrom = pass?.validFrom || '—'
  const validTo = pass?.validTo || '—'
  const qrPayload = String(
    pass?.ticketNo || pass?.idNo || pass?.id || orderId || 'MEETICKET-BUSPASS',
  )
  const photoUrl = (() => {
    const img = String(pass?.image || cachedIssued?.profileImgUrl || '').trim()
    if (!img) return ''
    if (img.startsWith('http') || img.startsWith('data:')) return img
    return ''
  })()
  const initials = holderName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('') || 'PH'

  const fares = fareLinesFromPass(pass, toNumber(payload?.amount || cachedIssued?.amount))

  if (!orderId) {
    return (
      <div className="bp-success">
        <header className="bp-success__header">
          <button
            type="button"
            className="bp-success__back"
            onClick={() => navigate('/bus-pass')}
            aria-label="Go back"
          >
            <BackIcon size={22} />
          </button>
          <div className="bp-success__titles">
            <h1 className="bp-success__title">Bus Pass Details</h1>
          </div>
          <img className="bp-success__logo" src={meeticketLogo} alt="MeeTicket" />
        </header>
        <p className="bp-success__banner bp-success__banner--error" role="alert">
          {error}
        </p>
      </div>
    )
  }

  return (
    <div className="bp-success">
      <header className="bp-success__header">
        <button
          type="button"
          className="bp-success__back"
          onClick={() => navigate('/bus-pass')}
          aria-label="Go back"
        >
          <BackIcon size={22} />
        </button>
        <div className="bp-success__titles">
          <h1 className="bp-success__title">Bus Pass Details</h1>
          <p className="bp-success__mobile">Mobile No : {mobile}</p>
        </div>
        <img className="bp-success__logo" src={meeticketLogo} alt="MeeTicket" />
      </header>

      <div className="bp-success__body">
        {loadState === 'error' ? (
          <p className="bp-success__banner bp-success__banner--error" role="alert">
            {error}
          </p>
        ) : null}
        {loadState === 'loading' && !pass ? (
          <p className="bp-success__banner" role="status">
            Loading pass for order…
          </p>
        ) : null}

        <section className="bp-success__scan" aria-label="Scan QR">
          <div className="bp-success__scan-top">
            <span className="bp-success__ready">
              <span className="bp-success__ready-dot" aria-hidden="true" />
              CONDUCTOR SCAN READY
            </span>
            <span className="bp-success__clock">
              <ClockIcon />
              {formatClock(now)} IST
            </span>
          </div>

          <div className="bp-success__qr-frame">
            <span className="bp-success__corner bp-success__corner--tl" aria-hidden="true" />
            <span className="bp-success__corner bp-success__corner--tr" aria-hidden="true" />
            <span className="bp-success__corner bp-success__corner--bl" aria-hidden="true" />
            <span className="bp-success__corner bp-success__corner--br" aria-hidden="true" />
            <div className="bp-success__qr">
              <QRCode value={qrPayload} size={168} />
              <span className="bp-success__scanline" aria-hidden="true" />
            </div>
          </div>

          <p className="bp-success__ocr">
            <SunIcon />
            Screen brightness automatically tuned for OCR
          </p>
        </section>

        <section className="bp-success__id" aria-label="Digital pass card">
          <img className="bp-success__watermark" src={tgsrtcLogo} alt="" aria-hidden="true" />

          <div className="bp-success__id-top">
            <img className="bp-success__seal" src={tgsrtcLogo} alt="" />
            <div className="bp-success__org">
              <p className="bp-success__org-govt">GOVT OF TELANGANA • TGSRTC</p>
              <p className="bp-success__org-pass">{String(passName).toUpperCase()}</p>
            </div>
            <img className="bp-success__seal" src={meeticketLogo} alt="" />
          </div>

          <div className="bp-success__id-mid">
            <div className="bp-success__media">
              {photoUrl ? (
                <img className="bp-success__photo" src={photoUrl} alt="" />
              ) : (
                <div className="bp-success__photo" aria-hidden="true">
                  {initials}
                </div>
              )}
              <div className="bp-success__mini-qr">
                <QRCode value={qrPayload} size={56} />
              </div>
            </div>

            <div className="bp-success__fields">
              <p className="bp-success__label">Passenger Name</p>
              <p className="bp-success__value bp-success__value--lg">{holderName}</p>
              <p className="bp-success__label">Age / Gender</p>
              <p className="bp-success__value">
                {age}, {gender}
              </p>
              <p className="bp-success__label">Address</p>
              <p className="bp-success__value">{address}</p>
              <p className="bp-success__label">Pass ID No.</p>
              <p className="bp-success__value bp-success__value--lg">{passIdNo}</p>
            </div>
          </div>

          <div className="bp-success__id-foot">
            <span className="bp-success__valid-left">
              <CalendarMiniIcon />
              Valid: {validFrom} to {validTo}
            </span>
            <span className="bp-success__valid-right">
              {pass?.status === 'expired' ? 'EXPIRED' : 'ACTIVE ID'}
            </span>
          </div>
        </section>

        <section className="bp-success__fare" aria-label="Fare breakdown">
          <div className="bp-success__fare-meta">
            <span>
              Ticket No: <strong>{ticketNo}</strong>
            </span>
            <span>
              Date: <strong>{issuedOn}</strong>
            </span>
          </div>
          <h2 className="bp-success__fare-title">Fare Breakdown</h2>
          <ul className="bp-success__fare-list">
            {fares.lines.map((row) => (
              <li key={row.label}>
                <span>{row.label}</span>
                <strong>{formatInr(row.amount)}</strong>
              </li>
            ))}
          </ul>
          <div className="bp-success__fare-divider" aria-hidden="true" />
          <div className="bp-success__fare-total">
            <span>Total Amount Charged</span>
            <strong>{formatInr(fares.total)}</strong>
          </div>
        </section>

        <details className="bp-success__terms">
          <summary>View Terms &amp; Conditions</summary>
          <p>
            This pass is issued subject to TGSRTC rules. Non-transferable. Produce on demand.
            Misuse may attract penalty as per TGMV Rules. Order reference: {orderId}.
          </p>
        </details>
      </div>

      <footer className="bp-success__footer">
        <button
          type="button"
          className="bp-success__cta"
          onClick={() => navigate('/gotohome')}
        >
          Go Back Home
        </button>
      </footer>
    </div>
  )
}
