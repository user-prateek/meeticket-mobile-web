import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import meeticketLogo from '../../assets/brands/meeticket.png'
import {
  getBusPassBearerToken,
  loadPassDetails,
  pickDefaultPassSubType,
} from '../../api/busPass'
import { BackIcon } from '../../components/icons'
import { useAppNavigate } from '../../hooks/useAppNavigate'
import { useAppSession } from '../../hooks/useAppSession'
import { parseUserQuery } from '../../lib/userContext'
import { PASS_CATALOG } from './passData'
import './PassDetailsPage.css'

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
    <span className="bp-detail__check" aria-hidden="true">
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

/** Map API pass → pass-photo card fields (badge / scope / tiers). */
function resolvePassCardMeta(pass) {
  const name = String(pass?.name || '')
  const lower = name.toLowerCase()
  const catalog = Object.values(PASS_CATALOG).find(
    (item) => item.name.toLowerCase() === lower || lower.includes(item.id.replace(/-/g, ' ')),
  )

  if (catalog) {
    return {
      badge: catalog.badge,
      scope: catalog.scope,
      serviceTier: catalog.feature,
      validityScope: catalog.validity,
      rfid: '•••• 4092 RFID',
    }
  }

  if (lower.includes('pushpak')) {
    return {
      badge: 'EXPRESS AIRPORT LINER',
      scope: 'City & Airport',
      serviceTier: 'All A/C & Non-A/C Metro',
      validityScope: 'City + Sub-Urban Limits',
      rfid: '•••• 4092 RFID',
    }
  }

  return {
    badge: pass?.isRouteBased ? 'ROUTE BASED' : 'CITY PASS',
    scope: pass?.isRouteBased ? 'Route Limits' : 'City Limits',
    serviceTier: pass?.isCgg ? 'CGG Enabled Services' : 'City Bus Services',
    validityScope: pass?.isRouteBased ? 'Selected Route Corridor' : 'City & Sub-Urban Limits',
    rfid: '•••• 4092 RFID',
  }
}

function resolveMbt(user) {
  const fromSession = String(user?.metroBearerToken || getBusPassBearerToken() || '').trim()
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

export function PassDetailsPage() {
  const navigate = useAppNavigate()
  const { user } = useAppSession()
  const [params] = useSearchParams()
  const passTypeId = String(params.get('type') || '').trim()
  const mbt = resolveMbt(user)

  const [accepted, setAccepted] = useState(true)
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState('')
  const [detail, setDetail] = useState(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    if (!passTypeId) {
      setStatus('error')
      setError('Missing pass type')
      return undefined
    }

    // Wait quietly for session capture — never flash a missing-mbt error.
    if (!mbt) {
      setStatus('loading')
      setError('')
      const timer = window.setTimeout(() => {
        if (!resolveMbt(user)) {
          setError('Missing mbt — open Bus Pass with ?mbt=<token>')
          setStatus('error')
        }
      }, 1500)
      return () => window.clearTimeout(timer)
    }

    const controller = new AbortController()
    setStatus((prev) => (prev === 'ready' ? prev : 'loading'))
    setError('')

    loadPassDetails(passTypeId, { signal: controller.signal })
      .then((next) => {
        setDetail(next)
        setStatus('ready')
      })
      .catch((err) => {
        if (isAbortError(err)) return
        setError(err?.message || 'Could not load pass details')
        setStatus('error')
      })

    return () => controller.abort()
  }, [passTypeId, mbt, reloadKey, user])

  const priceLabel = useMemo(() => {
    if (!detail?.amount) return ''
    if (detail.amount.subTypes?.length) {
      const prices = detail.amount.subTypes.map((row) => row.price).filter((n) => n > 0)
      if (!prices.length) return detail.amount.totalAmountLabel
      const min = Math.min(...prices)
      const max = Math.max(...prices)
      return min === max
        ? `₹${min.toLocaleString('en-IN')}`
        : `₹${min.toLocaleString('en-IN')} – ₹${max.toLocaleString('en-IN')}`
    }
    return detail.amount.totalAmountLabel || detail.amount.passAmountLabel
  }, [detail])

  const canApply = accepted && status === 'ready' && detail?.eligibility?.eligible !== false
  const showContent = Boolean(detail)
  const showHardError = status === 'error' && !detail
  const subTypes = detail?.amount?.subTypes?.filter((row) => row.price > 0) || []
  const defaultSubType = useMemo(
    () => pickDefaultPassSubType(detail?.amount?.subTypes || []),
    [detail],
  )
  const cardMeta = useMemo(
    () => (detail?.pass ? resolvePassCardMeta(detail.pass) : null),
    [detail],
  )

  function goApply() {
    navigate(`/bus-pass/apply?type=${encodeURIComponent(passTypeId)}`)
  }

  return (
    <div className="bp-detail">
      <header className="bp-detail__header">
        <button
          type="button"
          className="bp-detail__back"
          onClick={() => navigate(-1)}
          aria-label="Go back"
        >
          <BackIcon size={22} />
        </button>
        <div className="bp-detail__titles">
          <p className="bp-detail__eyebrow">BUS PASS DETAILS</p>
          <h1 className="bp-detail__title">{detail?.pass?.name || 'Bus Pass'}</h1>
        </div>
        <img className="bp-detail__logo" src={meeticketLogo} alt="MeeTicket" />
      </header>

      <div className="bp-detail__body">
        {showHardError ? (
          <div className="bp-detail__status bp-detail__status--error" role="alert">
            <p>{error}</p>
            <button type="button" onClick={() => setReloadKey((n) => n + 1)}>
              Retry
            </button>
          </div>
        ) : null}

        {showContent ? (
          <>
            <section className="bp-detail__card" aria-label={`${detail.pass.name} summary`}>
              {/* Pass photo layout (4 bands):
                  1) badge + NFC
                  2) pass name
                  3) RFID + scope pill
                  4) SERVICE TIER | VALIDITY SCOPE */}
              <div className="bp-detail__card-top">
                <span className="bp-detail__badge">{cardMeta.badge}</span>
                <span className="bp-detail__nfc" aria-hidden="true">
                  <ContactlessIcon />
                </span>
              </div>

              <h2 className="bp-detail__card-name">{detail.pass.name}</h2>

              <div className="bp-detail__meta-row">
                <div className="bp-detail__rfid">
                  <RfidChipIcon />
                  <span>{cardMeta.rfid}</span>
                </div>
                <span className="bp-detail__scope-tag">
                  <BusTagIcon />
                  {cardMeta.scope}
                </span>
              </div>

              <div className="bp-detail__card-divider" />

              <div className="bp-detail__stats">
                <div className="bp-detail__stat">
                  <p className="bp-detail__stat-label">SERVICE TIER</p>
                  <p className="bp-detail__stat-value">{cardMeta.serviceTier}</p>
                </div>
                <div className="bp-detail__stat">
                  <p className="bp-detail__stat-label">VALIDITY SCOPE</p>
                  <p className="bp-detail__stat-value bp-detail__stat-value--accent">
                    {cardMeta.validityScope}
                  </p>
                </div>
              </div>

              {priceLabel ? (
                <p className="bp-detail__price bp-detail__price--on-card">
                  {priceLabel}
                  {defaultSubType ? ` · ${defaultSubType.name}` : ''}
                </p>
              ) : null}

              {detail.eligibility?.message ? (
                <p
                  className={
                    detail.eligibility.eligible
                      ? 'bp-detail__eligible'
                      : 'bp-detail__ineligible'
                  }
                >
                  {detail.eligibility.message}
                </p>
              ) : null}
            </section>

            {subTypes.length ? (
              <section className="bp-detail__fares" aria-label="Pass fares">
                <h2 className="bp-detail__fares-title">Fare options</h2>
                <p className="bp-detail__fares-note">
                  Applicable fare is set from age and gender on the next step.
                </p>
                <ul className="bp-detail__fare-list">
                  {subTypes.map((row) => (
                    <li key={String(row.id || row.name)} className="bp-detail__fare-item">
                      <span>{row.name}</span>
                      <strong>{row.priceLabel}</strong>
                    </li>
                  ))}
                </ul>
              </section>
            ) : (
              <section className="bp-detail__fares" aria-label="Pass fares">
                <h2 className="bp-detail__fares-title">Fare</h2>
                <ul className="bp-detail__fare-list">
                  <li className="bp-detail__fare-item">
                    <span>Pass amount</span>
                    <strong>{detail.amount.passAmountLabel}</strong>
                  </li>
                  <li className="bp-detail__fare-item">
                    <span>ID charges</span>
                    <strong>₹{detail.amount.idCharges.toLocaleString('en-IN')}</strong>
                  </li>
                  <li className="bp-detail__fare-item is-default">
                    <span>Total</span>
                    <strong>{detail.amount.totalAmountLabel}</strong>
                  </li>
                </ul>
              </section>
            )}

            {detail.descriptions.descriptionLines.length ? (
              <section className="bp-detail__desc">
                <h2 className="bp-detail__desc-title">Description</h2>
                <ul className="bp-detail__list">
                  {detail.descriptions.descriptionLines.map((text) => (
                    <li key={text} className="bp-detail__item">
                      <CheckBullet />
                      <span>{text}</span>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </>
        ) : (
          <div className="bp-detail__boot" aria-busy="true" aria-label="Loading" />
        )}
      </div>

      <footer className="bp-detail__footer">
        <label className="bp-detail__terms">
          <input
            type="checkbox"
            checked={accepted}
            onChange={(event) => setAccepted(event.target.checked)}
          />
          <span className="bp-detail__terms-box" aria-hidden="true">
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
          <span className="bp-detail__terms-copy">I Accept the Terms &amp; Conditions</span>
        </label>

        <button
          type="button"
          className="bp-detail__cta"
          disabled={!canApply}
          onClick={goApply}
        >
          Apply Now
        </button>
      </footer>
    </div>
  )
}
