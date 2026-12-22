import { useEffect, useMemo, useState } from 'react'
import QRCode from 'react-qr-code'
import { useSearchParams } from 'react-router-dom'
import meeticketLogo from '../../assets/brands/meeticket.png'
import {
  fetchWalkerPassOrderStatus,
  getWalkerPassBearerToken,
  loadWalkerPassDetails,
  readSelectedWalkerPass,
  readWalkerApplyResult,
  resolveWalkerParkId,
  viewWalkerPass,
} from '../../api/walkerPass'
import { BackIcon } from '../../components/icons'
import { useAppNavigate } from '../../hooks/useAppNavigate'
import { useAppSession } from '../../hooks/useAppSession'
import { parseUserQuery } from '../../lib/userContext'
import './WalkerPassSuccessPage.css'

const DEFAULT_SHALL_NOT = [
  'Destroy or damage the wildlife, flora or fauna in any manner.',
  'Set fire or light candles / incense inside the garden premises.',
  'Litter or dispose waste outside designated bins.',
  'Feed, tease or chase animals / birds in the garden.',
  'Pluck flowers, fruits, leaves or dig plants.',
  'Play loud music or use amplifiers without permission.',
  'Bring pets, alcohol or intoxicating substances.',
  'Park vehicles in undesignated areas.',
  'Enter restricted / closed zones after notified hours.',
  'Misuse the pass or transfer it to another person.',
]

const DEFAULT_ABIDE =
  'I shall abide by the provisions of Forest Act 1967 & Wildlife Protection Act 1972 and Rules made thereunder'

function formatClock(date) {
  return date.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })
}

function formatValidUntil(days = 30) {
  const end = new Date()
  end.setDate(end.getDate() + days)
  return end
    .toLocaleDateString('en-GB', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    })
    .replace(/\//g, '-')
}

/** Split passActualName on newlines for extra card lines. */
function splitActualName(value) {
  return String(value || '')
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
}

/**
 * passDescription → rules list + optional footer (last block after blank line,
 * or last line if it looks like an “abide / forest act” footer).
 */
function parsePassDescription(raw) {
  const text = String(raw || '').trim()
  if (!text) {
    return { rules: DEFAULT_SHALL_NOT, footer: DEFAULT_ABIDE }
  }
  const blocks = text
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean)
  if (blocks.length >= 2) {
    const footer = blocks[blocks.length - 1]
    const rulesText = blocks.slice(0, -1).join('\n')
    const rules = rulesText
      .split(/\n+/)
      .map((line) => line.replace(/^\s*\d+[.)]\s*/, '').trim())
      .filter(Boolean)
    return {
      rules: rules.length ? rules : DEFAULT_SHALL_NOT,
      footer: footer || DEFAULT_ABIDE,
    }
  }
  const lines = text
    .split(/\n+/)
    .map((line) => line.replace(/^\s*\d+[.)]\s*/, '').trim())
    .filter(Boolean)
  if (lines.length >= 2 && /abide|forest act|wildlife/i.test(lines[lines.length - 1])) {
    return {
      rules: lines.slice(0, -1),
      footer: lines[lines.length - 1],
    }
  }
  return { rules: lines.length ? lines : DEFAULT_SHALL_NOT, footer: DEFAULT_ABIDE }
}

function httpPhotoUrl(value) {
  const url = String(value || '').trim()
  if (/^https?:\/\//i.test(url)) return url
  return ''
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

function EmergencyDocIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M7 3.5h7.5L19 8v12.5H7V3.5Z"
        stroke="#fff"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M14.5 3.5V8H19" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" />
      <path
        d="M10.5 14.2c1.4-1.6 3.6-1.6 5 0"
        stroke="#fff"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <circle cx="13" cy="12.2" r="1.1" fill="#fff" />
    </svg>
  )
}

function DeccanMark() {
  return (
    <div className="wp-success__deccan" aria-hidden="true">
      <svg width="28" height="28" viewBox="0 0 28 28" fill="none">
        <path
          d="M14 5c2.2 2.4 3.4 4.2 3.4 6.4 0 1.5-.6 2.8-1.6 3.7L14 22l-1.8-6.9c-1-1-1.6-2.2-1.6-3.7C10.6 9.2 11.8 7.4 14 5Z"
          stroke="#fff"
          strokeWidth="1.4"
        />
        <path
          d="M9 9.5c1.2.4 2 .4 3 0M16 9.5c1 .4 1.8.4 3 0"
          stroke="#fff"
          strokeWidth="1.3"
          strokeLinecap="round"
        />
      </svg>
      <span>DECCAN</span>
      <span className="wp-success__deccan-sub">WOODS AND TRAILS</span>
    </div>
  )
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

export function WalkerPassSuccessPage() {
  const navigate = useAppNavigate()
  const { user } = useAppSession()
  const [params] = useSearchParams()
  const typeId = String(params.get('type') || '').trim()
  const parkId = resolveWalkerParkId(params)
  const orderIdFromUrl = String(params.get('order') || '').trim()
  const passUserIdParam = String(
    params.get('passUserDetailsId') ||
      params.get('passUserId') ||
      params.get('passId') ||
      '',
  ).trim()
  const mbt = resolveMbt(user)

  const applyResult = useMemo(() => readWalkerApplyResult(), [])
  const [catalogPass, setCatalogPass] = useState(() => readSelectedWalkerPass(typeId, parkId))
  const [viewed, setViewed] = useState(null)
  const [orderStatus, setOrderStatus] = useState(null)
  const [verifyState, setVerifyState] = useState(orderIdFromUrl ? 'verifying' : 'skipped')
  const [verifyError, setVerifyError] = useState('')
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(id)
  }, [])

  useEffect(() => {
    if (!typeId) return undefined
    const controller = new AbortController()
    loadWalkerPassDetails(typeId, parkId, { signal: controller.signal })
      .then(setCatalogPass)
      .catch((err) => {
        if (isAbortError(err)) return
      })
    return () => controller.abort()
  }, [typeId, parkId])

  useEffect(() => {
    if (!orderIdFromUrl || !mbt) return undefined
    const controller = new AbortController()
    setVerifyState('verifying')
    fetchWalkerPassOrderStatus(orderIdFromUrl, { signal: controller.signal })
      .then((status) => {
        setOrderStatus(status)
        if (status.pass) setViewed((prev) => prev || status.pass)
        setVerifyState(status.isSuccess ? 'verified' : status.isPending ? 'pending' : 'failed')
        setVerifyError(status.resultMsg || '')
      })
      .catch((err) => {
        if (isAbortError(err)) return
        setVerifyState('error')
        setVerifyError(err?.message || 'Could not verify payment')
      })
    return () => controller.abort()
  }, [orderIdFromUrl, mbt])

  const statusPassUserId = orderStatus?.passUserDetailsId || ''
  useEffect(() => {
    const passUserDetailsId = statusPassUserId || passUserIdParam || applyResult?.passUserId
    if (!passUserDetailsId || !mbt) return undefined
    if (verifyState === 'failed' || verifyState === 'pending') return undefined
    const controller = new AbortController()
    viewWalkerPass(passUserDetailsId, { signal: controller.signal })
      .then((pass) => {
        if (pass) setViewed(pass)
      })
      .catch((err) => {
        if (isAbortError(err)) return
      })
    return () => controller.abort()
  }, [statusPassUserId, passUserIdParam, applyResult?.passUserId, mbt, verifyState])

  const paymentBlocked = verifyState === 'failed' || verifyState === 'pending'

  // --- Field mapping matches native ViewPass screen ---
  const passUserDetailsId = String(
    viewed?.passUserDetailsId ||
      statusPassUserId ||
      applyResult?.passUserId ||
      passUserIdParam ||
      '',
  ).trim()

  const orderId = String(viewed?.orderId || orderIdFromUrl || applyResult?.orderId || '').trim()

  // QR: bookingId → orderId → passUserDetailsId
  const qrPayload =
    String(viewed?.bookingId || '').trim() ||
    orderId ||
    passUserDetailsId ||
    'MEETICKET-WALKERPASS'

  // Passenger name — uppercase on card
  const holderName = String(
    viewed?.userName || applyResult?.holderName || user?.name || 'Pass Holder',
  )
    .trim()
    .toUpperCase()

  const photoUrl = httpPhotoUrl(viewed?.userImage || applyResult?.photoUrl)

  // Pass Type
  const passTypeName =
    viewed?.passName ||
    catalogPass?.name ||
    applyResult?.passName ||
    "Walker's Pass"

  // Extra name line(s), split on \n
  const actualNameLines = splitActualName(viewed?.passActualName)

  // Park name at top of card
  const parkName = viewed?.parkName || 'S.K.V.B.R BOTANICAL GARDEN'

  // Form No
  const formNo = passUserDetailsId || '—'

  // Valid up to
  const validTo =
    viewed?.validTo ||
    formatValidUntil(catalogPass?.kind === 'annual' ? 365 : 30)

  const isExpired = Boolean(viewed?.isExpired)

  const emergencyContact =
    viewed?.emergencyContactNumber || '+91 8008301605'

  const { rules, footer } = useMemo(
    () => parsePassDescription(viewed?.passDescription),
    [viewed?.passDescription],
  )

  // Stored from API but not shown: dateOfBirth, gender, mobileNumber, price, validFrom
  const initials =
    holderName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0] || '')
      .join('') || 'PH'

  return (
    <div className="wp-success">
      <header className="wp-success__header">
        <button
          type="button"
          className="wp-success__back"
          onClick={() => navigate(`/walker-pass?parkId=${encodeURIComponent(parkId)}`)}
          aria-label="Go back"
        >
          <BackIcon size={22} />
        </button>
        <div className="wp-success__titles">
          <h1 className="wp-success__title">{passTypeName}</h1>
        </div>
        <img className="wp-success__logo" src={meeticketLogo} alt="MeeTicket" />
      </header>

      <div className="wp-success__body">
        {verifyState === 'verifying' ? (
          <p className="wp-success__notice" role="status">
            Verifying payment…
          </p>
        ) : null}
        {paymentBlocked || verifyState === 'error' ? (
          <div className="wp-success__notice is-error" role="alert">
            <p>
              {verifyState === 'pending'
                ? 'Payment is still pending. Your pass will appear once it is confirmed.'
                : verifyError || 'Payment could not be verified.'}
            </p>
            {orderIdFromUrl ? <p className="wp-success__notice-order">Order: {orderIdFromUrl}</p> : null}
          </div>
        ) : null}

        {paymentBlocked || verifyState === 'verifying' ? null : (
        <>
        <section className="wp-success__scan" aria-label="Scan QR">
          <div className="wp-success__scan-top">
            <span className="wp-success__ready">
              <span className="wp-success__ready-dot" aria-hidden="true" />
              CONDUCTOR SCAN READY
            </span>
            <span className="wp-success__clock">
              <ClockIcon />
              {formatClock(now)} IST
            </span>
          </div>

          <div className="wp-success__qr-frame">
            <span className="wp-success__corner wp-success__corner--tl" aria-hidden="true" />
            <span className="wp-success__corner wp-success__corner--tr" aria-hidden="true" />
            <span className="wp-success__corner wp-success__corner--bl" aria-hidden="true" />
            <span className="wp-success__corner wp-success__corner--br" aria-hidden="true" />
            <div className="wp-success__qr">
              <QRCode value={String(qrPayload)} size={168} />
              <span className="wp-success__scanline" aria-hidden="true" />
            </div>
          </div>

          <p className="wp-success__ocr">
            <SunIcon />
            Screen brightness automatically tuned for OCR
          </p>
        </section>

        <section
          className={`wp-success__id${isExpired ? ' is-expired' : ''}`}
          aria-label="Digital pass card"
        >
          <div className="wp-success__id-top">
            <img className="wp-success__seal" src={meeticketLogo} alt="" />
            <div className="wp-success__org">
              <p className="wp-success__org-name">
                TELANGANA FOREST DEVELOPMENT CORPORATION LTD.
              </p>
              <p className="wp-success__org-place">{parkName}</p>
            </div>
            <DeccanMark />
          </div>

          <div className="wp-success__id-mid">
            <div className="wp-success__media">
              {photoUrl ? (
                <img className="wp-success__photo" src={photoUrl} alt="" />
              ) : (
                <div className="wp-success__photo" aria-hidden="true">
                  {initials}
                </div>
              )}
              <div className="wp-success__mini-qr">
                <QRCode value={String(qrPayload)} size={56} />
              </div>
            </div>
            <div className="wp-success__fields">
              <p className="wp-success__label">Passenger Name</p>
              <p className="wp-success__value">{holderName}</p>
              {actualNameLines.map((line) => (
                <p key={line} className="wp-success__actual-name">
                  {line}
                </p>
              ))}
              <p className="wp-success__label">Form No</p>
              <p className="wp-success__value">{formNo}</p>
              <p className="wp-success__label">Pass Type</p>
              <p className="wp-success__value">{passTypeName}</p>
            </div>
          </div>

          <div className="wp-success__id-foot">
            <span className="wp-success__valid-until">
              <CalendarMiniIcon />
              Valid up to: <strong>{validTo}</strong>
            </span>
            <span className="wp-success__locked">
              <span className="wp-success__locked-dot" aria-hidden="true" />
              {isExpired ? 'Expired' : 'Not Transferable'}
            </span>
          </div>
        </section>
        </>
        )}

        <section className="wp-success__rules" aria-label="Emergency and rules">
          <div className="wp-success__emergency">
            <EmergencyDocIcon />
            <span>EMERGENCY CONTACT NUMBER: {emergencyContact}</span>
          </div>
          <div className="wp-success__rules-body">
            <h2 className="wp-success__shall">
              <span>Shall Not</span>
            </h2>
            <ol className="wp-success__list">
              {rules.map((rule) => (
                <li key={rule}>{rule}</li>
              ))}
            </ol>
            <p className="wp-success__abide">{footer}</p>
          </div>
        </section>
      </div>

      <footer className="wp-success__footer">
        <button
          type="button"
          className="wp-success__cta"
          onClick={() => navigate('/gotohome')}
        >
          Go Back Home
        </button>
      </footer>
    </div>
  )
}
