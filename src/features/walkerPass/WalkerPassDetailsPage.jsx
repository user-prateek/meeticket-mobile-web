import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import meeticketLogo from '../../assets/brands/meeticket.png'
import {
  getWalkerPassBearerToken,
  loadWalkerPassDetails,
  rememberSelectedWalkerPass,
  resolveWalkerParkId,
} from '../../api/walkerPass'
import { BackIcon } from '../../components/icons'
import { useAppNavigate } from '../../hooks/useAppNavigate'
import { useAppSession } from '../../hooks/useAppSession'
import { parseUserQuery } from '../../lib/userContext'
import './WalkerPassDetailsPage.css'

function ContactlessIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M9 8.5c1.8 1.8 1.8 5.2 0 7M12 6c3.2 3.2 3.2 8.8 0 12M15 3.8c4.5 4.5 4.5 11.9 0 16.4"
        stroke="#88E4BA"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  )
}

function RfidChipIcon() {
  return (
    <svg width="22" height="16" viewBox="0 0 22 16" fill="none" aria-hidden="true">
      <rect x="0.5" y="0.5" width="21" height="15" rx="2.5" fill="#C78031" stroke="#A86828" />
      <path d="M6 4.5h10M6 8h10M6 11.5h7" stroke="#F3D7A8" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  )
}

function BusTagIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="4" y="4" width="16" height="13" rx="2" fill="#F8E164" />
      <path d="M6.5 9.5h11" stroke="#27544C" strokeWidth="1.4" />
      <circle cx="8" cy="19" r="1.6" fill="#F8E164" />
      <circle cx="16" cy="19" r="1.6" fill="#F8E164" />
    </svg>
  )
}

function CheckBullet() {
  return (
    <span className="wp-detail__check" aria-hidden="true">
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
        <path
          d="M6 12.5 10 16.5 18 8"
          stroke="#fff"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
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

export function WalkerPassDetailsPage() {
  const navigate = useAppNavigate()
  const { user } = useAppSession()
  const [params] = useSearchParams()
  const typeId = String(params.get('type') || '').trim()
  const parkId = resolveWalkerParkId(params)
  const mbt = resolveMbt(user)

  const [accepted, setAccepted] = useState(true)
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState('')
  const [pass, setPass] = useState(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    if (!typeId) {
      setStatus('error')
      setError('Missing pass type')
      return undefined
    }

    if (!mbt) {
      setStatus('loading')
      setError('')
      const timer = window.setTimeout(() => {
        if (!resolveMbt(user)) {
          setError('Missing mbt — open as /walker-pass?mbt=<token>')
          setStatus('error')
        }
      }, 1500)
      return () => window.clearTimeout(timer)
    }

    const controller = new AbortController()
    setStatus('loading')
    setError('')

    loadWalkerPassDetails(typeId, parkId, { signal: controller.signal })
      .then((detail) => {
        setPass(detail)
        rememberSelectedWalkerPass(detail)
        setStatus('ready')
      })
      .catch((err) => {
        if (isAbortError(err)) return
        setError(err?.message || 'Could not load pass details')
        setStatus('error')
      })

    return () => controller.abort()
  }, [typeId, parkId, mbt, reloadKey, user])

  function goApply() {
    if (!pass) return
    const qs = new URLSearchParams({
      type: String(pass.id),
      parkId: String(pass.parkId || parkId),
    })
    navigate(`/walker-pass/apply?${qs.toString()}`)
  }

  return (
    <div className="wp-detail">
      <header className="wp-detail__header">
        <button
          type="button"
          className="wp-detail__back"
          onClick={() => navigate(-1)}
          aria-label="Go back"
        >
          <BackIcon size={22} />
        </button>
        <div className="wp-detail__titles">
          <p className="wp-detail__eyebrow">WALKER&apos;S PASS DETAILS</p>
          <h1 className="wp-detail__title">{pass?.name || 'Walker’s Pass'}</h1>
        </div>
        <img className="wp-detail__logo" src={meeticketLogo} alt="MeeTicket" />
      </header>

      {status === 'loading' ? (
        <p className="wp-detail__status" role="status">
          Loading details…
        </p>
      ) : null}

      {status === 'error' ? (
        <div className="wp-detail__status wp-detail__status--error" role="alert">
          <p>{error}</p>
          <button type="button" onClick={() => setReloadKey((n) => n + 1)}>
            Retry
          </button>
        </div>
      ) : null}

      {status === 'ready' && pass ? (
        <>
          <div className="wp-detail__body">
            <section className="wp-detail__card" aria-label={`${pass.name} summary`}>
              <div className="wp-detail__card-top">
                <span className="wp-detail__badge">{pass.category}</span>
                <span className="wp-detail__nfc" aria-hidden="true">
                  <ContactlessIcon />
                </span>
              </div>

              <h2 className="wp-detail__card-name">{pass.name}</h2>

              <div className="wp-detail__meta-row">
                <div className="wp-detail__rfid">
                  <RfidChipIcon />
                  <span>{pass.rfid}</span>
                </div>
                <span className="wp-detail__scope-tag">
                  <BusTagIcon />
                  {pass.authority}
                </span>
              </div>

              <div className="wp-detail__card-divider" />

              <div className="wp-detail__stats">
                <div className="wp-detail__stat">
                  <p className="wp-detail__stat-label">SERVICE TIER</p>
                  <p className="wp-detail__stat-value">{pass.serviceTier}</p>
                </div>
                <div className="wp-detail__stat">
                  <p className="wp-detail__stat-label">VALIDITY SCOPE</p>
                  <p className="wp-detail__stat-value wp-detail__stat-value--accent">
                    {pass.validityScope}
                  </p>
                </div>
              </div>
            </section>

            <section className="wp-detail__desc">
              <h2 className="wp-detail__desc-title">Description</h2>
              <ul className="wp-detail__list">
                {pass.descriptionLines.map((text) => (
                  <li key={text} className="wp-detail__item">
                    <CheckBullet />
                    <span>{text}</span>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <footer className="wp-detail__footer">
            <label className="wp-detail__terms">
              <input
                type="checkbox"
                checked={accepted}
                onChange={(event) => setAccepted(event.target.checked)}
              />
              <span className="wp-detail__terms-box" aria-hidden="true">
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
              <span className="wp-detail__terms-copy">I Accept the Terms &amp; Conditions</span>
            </label>

            <button
              type="button"
              className="wp-detail__cta"
              disabled={!accepted}
              onClick={goApply}
            >
              Apply Now
            </button>
          </footer>
        </>
      ) : null}
    </div>
  )
}
