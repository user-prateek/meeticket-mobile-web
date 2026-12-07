import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import meeticketLogo from '../../assets/brands/meeticket.png'
import {
  fetchWalkerPassTypes,
  getWalkerPassBearerToken,
  rememberSelectedWalkerPass,
  resolveWalkerParkId,
} from '../../api/walkerPass'
import { BackIcon } from '../../components/icons'
import { useAppNavigate } from '../../hooks/useAppNavigate'
import { useAppSession } from '../../hooks/useAppSession'
import { parseUserQuery } from '../../lib/userContext'
import './WalkerPassTypesPage.css'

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

function InfoIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <circle cx="7" cy="7" r="6.25" stroke="#060496" strokeWidth="1.5" />
      <path d="M7 6.2V10" stroke="#060496" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="7" cy="4.2" r="0.9" fill="#060496" />
    </svg>
  )
}

function CheckMini() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <circle cx="6" cy="6" r="6" fill="#37B391" />
      <path
        d="M3.4 6.1 5.1 7.8 8.6 4.2"
        stroke="#fff"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function WalkerPassTypesPage() {
  const navigate = useAppNavigate()
  const { user } = useAppSession()
  const [params] = useSearchParams()
  const mbt = resolveMbt(user)
  const parkId = resolveWalkerParkId(params)

  const [passes, setPasses] = useState([])
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    if (!mbt) {
      setStatus('loading')
      setError('')
      const timer = window.setTimeout(() => {
        if (!resolveMbt(user)) {
          setPasses([])
          setError('Missing mbt — open as /walker-pass?mbt=<token>&parkId=<id>')
          setStatus('error')
        }
      }, 1500)
      return () => window.clearTimeout(timer)
    }

    const controller = new AbortController()
    setStatus((prev) => (prev === 'ready' ? prev : 'loading'))
    setError('')

    fetchWalkerPassTypes(parkId, { signal: controller.signal })
      .then((result) => {
        setPasses(result.passes)
        setStatus(result.passes.length ? 'ready' : 'empty')
      })
      .catch((err) => {
        if (isAbortError(err)) return
        setError(err?.message || 'Could not load Walker’s Pass types')
        setStatus('error')
      })

    return () => controller.abort()
  }, [mbt, parkId, reloadKey, user])

  function openDetails(pass) {
    rememberSelectedWalkerPass(pass)
    const qs = new URLSearchParams({
      type: String(pass.id),
      parkId: String(pass.parkId || parkId),
    })
    navigate(`/walker-pass/details?${qs.toString()}`)
  }

  return (
    <div className="wp-types">
      <header className="wp-types__header">
        <button
          type="button"
          className="wp-types__back"
          onClick={() => navigate(-1)}
          aria-label="Go back"
        >
          <BackIcon size={22} />
        </button>
        <h1 className="wp-types__title">Walker&apos;s Pass Types</h1>
        <img className="wp-types__logo" src={meeticketLogo} alt="MeeTicket" />
      </header>

      {status === 'loading' ? (
        <p className="wp-types__status" role="status">
          Loading pass types…
        </p>
      ) : null}

      {status === 'error' ? (
        <div className="wp-types__status wp-types__status--error" role="alert">
          <p>{error}</p>
          <button type="button" onClick={() => setReloadKey((n) => n + 1)}>
            Retry
          </button>
        </div>
      ) : null}

      {status === 'empty' ? (
        <p className="wp-types__status">No Walker&apos;s Pass types for this park.</p>
      ) : null}

      {status === 'ready' ? (
        <div className="wp-types__list">
          {passes.map((pass) => (
            <article
              key={pass.id}
              className="wp-types__card"
              style={{ borderLeftColor: pass.colorCode }}
            >
              <div className="wp-types__card-main">
                <img className="wp-types__thumb" src={pass.image} alt="" />
                <div className="wp-types__copy">
                  <div className="wp-types__row">
                    <div className="wp-types__name-wrap">
                      <h2 className="wp-types__name">{pass.name}</h2>
                      <InfoIcon />
                    </div>
                    <div className="wp-types__price-wrap">
                      <p className="wp-types__price">{pass.price}</p>
                      <p className="wp-types__price-note">{pass.priceNote}</p>
                    </div>
                  </div>
                  <p className="wp-types__validity">{pass.scope}</p>
                  <p className="wp-types__feature">
                    <CheckMini />
                    <span>{pass.feature}</span>
                  </p>
                </div>
              </div>
              <div className="wp-types__card-foot">
                <span className="wp-types__foot-label">{pass.footer}</span>
                <button
                  type="button"
                  className="wp-types__apply"
                  onClick={() => openDetails(pass)}
                >
                  View &amp; Apply &gt;
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : null}
    </div>
  )
}
