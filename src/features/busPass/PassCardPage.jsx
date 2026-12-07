import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import QRCode from 'react-qr-code'
import meeticketLogo from '../../assets/brands/meeticket.png'
import tgsrtcLogo from '../../assets/brands/tgsrtc.png'
import {
  fetchRenewalPassAmount,
  fetchTicketAndPassDetailsById,
  readOwnedPass,
  rememberOwnedPass,
  startBusPassRenewal,
} from '../../api/busPass'
import { BackIcon } from '../../components/icons'
import { useAppNavigate } from '../../hooks/useAppNavigate'
import './PassCardPage.css'

function formatLiveClock(date) {
  const day = date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: '2-digit',
  })
  const time = date.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  })
  return `${day} · ${time}`
}

function formatInr(amount) {
  const n = Number(amount)
  if (!Number.isFinite(n) || n <= 0) return '—'
  return `₹${n.toLocaleString('en-IN')}`
}

function CalendarMiniIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3" y="5" width="18" height="16" rx="2" stroke="#88E4BA" strokeWidth="1.6" />
      <path d="M3 10h18M8 3v4M16 3v4" stroke="#88E4BA" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}

export function PassCardPage() {
  const navigate = useAppNavigate()
  const [params] = useSearchParams()
  const passId = String(params.get('pass') || '').trim()

  const [pass, setPass] = useState(() => readOwnedPass(passId))
  const [renewPrice, setRenewPrice] = useState(0)
  const [renewing, setRenewing] = useState(false)
  const [error, setError] = useState('')
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(id)
  }, [])

  useEffect(() => {
    const cached = readOwnedPass(passId)
    if (cached) setPass(cached)
    if (!passId) return undefined

    const controller = new AbortController()
    fetchTicketAndPassDetailsById({ id: passId }, { signal: controller.signal })
      .then((data) => {
        const nested = data?.data && typeof data.data === 'object' ? data.data : data
        if (!nested || typeof nested !== 'object') return
        const merged = {
          ...(cached || {}),
          id: passId,
          passTypeId:
            String(nested.passTypeId || nested.passtypeId || cached?.passTypeId || '').trim(),
          name: String(nested.passTypeName || nested.passName || cached?.name || 'Bus Pass'),
          ticketNo: String(nested.ticketNo || nested.TicketNo || cached?.ticketNo || '—'),
          idNo: String(nested.idNo || nested.IdNo || nested.passIdNo || cached?.idNo || ''),
          applicationNo: String(
            nested.applicationNo || nested.ApplicationNo || cached?.applicationNo || passId,
          ),
          holderName: String(
            nested.employeeName || nested.holderName || cached?.holderName || 'Pass Holder',
          ),
          mobile: String(nested.employeeCellno || nested.mobile || cached?.mobile || ''),
          gender: String(nested.employeeGender || nested.gender || cached?.gender || ''),
          age: String(nested.age || cached?.age || ''),
          address: String(nested.applicantAddress || nested.address || cached?.address || ''),
          validFrom: String(nested.validFrom || nested.fromDate || cached?.validFrom || '—'),
          validTo: String(nested.validTo || nested.toDate || cached?.validTo || '—'),
          issuedOn: String(nested.issuedOn || nested.issueDate || cached?.issuedOn || '—'),
          amount: Number(nested.amount || nested.totalAmount || cached?.amount || 0),
          status: cached?.status || 'active',
          image: String(nested.image || cached?.image || ''),
          raw: nested,
        }
        setPass(merged)
        rememberOwnedPass(merged)
      })
      .catch(() => {
        /* keep cached */
      })

    return () => controller.abort()
  }, [passId])

  useEffect(() => {
    if (!pass?.passTypeId) return undefined
    const controller = new AbortController()
    fetchRenewalPassAmount(pass.passTypeId, { signal: controller.signal })
      .then((amount) => setRenewPrice(amount.totalAmount || pass.amount || 0))
      .catch(() => setRenewPrice(pass.amount || 0))
    return () => controller.abort()
  }, [pass?.passTypeId, pass?.amount])

  async function onRenew() {
    if (!pass || renewing) return
    setRenewing(true)
    setError('')
    try {
      await startBusPassRenewal(pass)
      navigate(`/bus-pass/payment?type=${encodeURIComponent(pass.passTypeId)}&renew=1`)
    } catch (err) {
      setError(err?.message || 'Could not start renewal')
    } finally {
      setRenewing(false)
    }
  }

  if (!pass) {
    return (
      <div className="bp-cardpage">
        <header className="bp-cardpage__header">
          <button
            type="button"
            className="bp-cardpage__back"
            onClick={() => navigate('/bus-pass/my-passes')}
            aria-label="Go back"
          >
            <BackIcon size={22} />
          </button>
          <div className="bp-cardpage__titles">
            <h1 className="bp-cardpage__title">Bus Pass Details</h1>
          </div>
          <img className="bp-cardpage__logo" src={tgsrtcLogo} alt="TGSRTC" />
        </header>
        <p className="bp-cardpage__empty">Pass not found. Open it from My Passes.</p>
      </div>
    )
  }

  const qrPayload = pass.idNo || pass.ticketNo || pass.id
  const initials = String(pass.holderName || 'PH')
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
  const expireLabel =
    pass.status === 'expired' ? 'Expired' : `Valid till ${pass.validTo}`

  return (
    <div className="bp-cardpage">
      <header className="bp-cardpage__header">
        <button
          type="button"
          className="bp-cardpage__back"
          onClick={() => navigate(`/bus-pass/history?pass=${encodeURIComponent(pass.id)}`)}
          aria-label="Go back"
        >
          <BackIcon size={22} />
        </button>
        <div className="bp-cardpage__titles">
          <h1 className="bp-cardpage__title">Bus Pass Details</h1>
          <p className="bp-cardpage__mobile">Mobile No : {pass.mobile || '—'}</p>
        </div>
        <img className="bp-cardpage__logo" src={tgsrtcLogo} alt="TGSRTC" />
      </header>

      <div className="bp-cardpage__body">
        <section className="bp-idfront" aria-label="Pass front">
          <img className="bp-idfront__watermark" src={tgsrtcLogo} alt="" aria-hidden="true" />

          <div className="bp-idfront__top">
            <img className="bp-idfront__seal" src={tgsrtcLogo} alt="" />
            <p className="bp-idfront__govt">GOVT OF TELANGANA · TGSRTC</p>
            <img className="bp-idfront__seal" src={meeticketLogo} alt="" />
          </div>

          <div className="bp-idfront__pill">{String(pass.name || 'BUS PASS').toUpperCase()}</div>

          <div className="bp-idfront__mid">
            <div className="bp-idfront__media">
              <div className="bp-idfront__photo" aria-hidden="true">
                {initials || 'PH'}
              </div>
              <div className="bp-idfront__qr">
                <QRCode value={String(qrPayload)} size={64} />
              </div>
            </div>

            <div className="bp-idfront__info">
              <p className="bp-idfront__label">Passenger Name</p>
              <p className="bp-idfront__value bp-idfront__value--lg">{pass.holderName}</p>
              <p className="bp-idfront__label">Age / Gender</p>
              <p className="bp-idfront__value">
                {pass.age || '—'}, {pass.gender || '—'}
              </p>
              <p className="bp-idfront__label">Address</p>
              <p className="bp-idfront__value">{pass.address || '—'}</p>
              <p className="bp-idfront__label">Pass ID No.</p>
              <p className="bp-idfront__value bp-idfront__value--lg">{pass.idNo}</p>
            </div>
          </div>

          <div className="bp-idfront__validity">
            <span className="bp-idfront__valid-left">
              <CalendarMiniIcon />
              Valid: {pass.validFrom} to {pass.validTo}
            </span>
            <span className="bp-idfront__valid-right">
              {pass.status === 'active' ? 'ACTIVE' : 'EXPIRED'}
            </span>
          </div>
        </section>

        <section className="bp-antifraud" aria-live="polite">
          <div className="bp-antifraud__title">
            <span className="bp-antifraud__dot" aria-hidden="true" />
            LIVE ANTI-FRAUD TIMESTAMP
          </div>
          <p className="bp-antifraud__clock">{formatLiveClock(now)}</p>
        </section>

        <section className="bp-idback" aria-label="Pass back">
          <div className="bp-idback__meta">
            <span>Ticket No: {pass.ticketNo}</span>
            <span>Date: {pass.issuedOn}</span>
          </div>
          <h3>Fare</h3>
          <ul className="bp-idback__fares">
            <li className="bp-idback__total">
              <span>Last amount / renew</span>
              <strong>{formatInr(renewPrice || pass.amount)}</strong>
            </li>
          </ul>
        </section>

        {error ? (
          <p className="bp-cardpage__error" role="alert">
            {error}
          </p>
        ) : null}
      </div>

      <footer className="bp-cardpage__footer">
        <div className="bp-cardpage__renew-meta">
          <p className={pass.status === 'expired' ? 'is-expired' : 'is-active'}>{expireLabel}</p>
          <p className="bp-cardpage__renew-price">{formatInr(renewPrice || pass.amount)}</p>
        </div>
        <button
          type="button"
          className="bp-cardpage__cta"
          disabled={renewing || !pass.passTypeId}
          onClick={onRenew}
        >
          {renewing ? 'Starting…' : 'Renew Pass Now'}
        </button>
      </footer>
    </div>
  )
}
