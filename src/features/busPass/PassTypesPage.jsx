import { useEffect, useState } from 'react'
import meeticketLogo from '../../assets/brands/meeticket.png'
import {
  fetchPassTypesByDistrict,
  getBusPassBearerToken,
  rememberSelectedPass,
} from '../../api/busPass'
import { BackIcon } from '../../components/icons'
import { useAppNavigate } from '../../hooks/useAppNavigate'
import { useAppSession } from '../../hooks/useAppSession'
import { parseUserQuery } from '../../lib/userContext'
import { PassThumb } from './PassThumb'
import './PassTypesPage.css'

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

function InfoIcon() {
  return (
    <svg className="bp-types__info" width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <circle cx="7" cy="7" r="6.25" stroke="#060496" strokeWidth="1.5" />
      <path d="M7 6.2V10" stroke="#060496" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="7" cy="4.2" r="0.9" fill="#060496" />
    </svg>
  )
}

function HelpIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <circle cx="8" cy="8" r="7.25" stroke="#fff" strokeWidth="1.5" />
      <path
        d="M5.9 6.1a2.1 2.1 0 1 1 3.4 1.65c-.55.4-.9.8-.9 1.45"
        stroke="#fff"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <circle cx="8" cy="11.4" r="0.85" fill="#fff" />
    </svg>
  )
}

export function PassTypesPage() {
  const navigate = useAppNavigate()
  const { user } = useAppSession()
  const mbt = resolveMbt(user)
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
          setError('Missing mbt — open as /bus-pass?mbt=<token>')
          setStatus('error')
        }
      }, 1500)
      return () => window.clearTimeout(timer)
    }

    const controller = new AbortController()
    setStatus((prev) => (prev === 'ready' ? prev : 'loading'))
    setError('')

    fetchPassTypesByDistrict(undefined, { signal: controller.signal })
      .then((list) => {
        setPasses(list)
        setStatus(list.length ? 'ready' : 'empty')
      })
      .catch((err) => {
        if (isAbortError(err)) return
        setError(err?.message || 'Could not load bus pass types')
        setStatus('error')
      })

    return () => controller.abort()
  }, [mbt, reloadKey, user])

  return (
    <div className="bp-types">
      <header className="bp-types__header">
        <button
          type="button"
          className="bp-types__back"
          onClick={() => navigate(-1)}
          aria-label="Go back"
        >
          <BackIcon size={22} />
        </button>
        <h1 className="bp-types__title">Bus Pass Types</h1>
        <img className="bp-types__logo" src={meeticketLogo} alt="MeeTicket" />
      </header>

      <div className="bp-types__list">
        {status === 'loading' ? <p className="bp-types__status">Loading pass types…</p> : null}

        {status === 'error' ? (
          <div className="bp-types__status bp-types__status--error" role="alert">
            <p>{error}</p>
            <button type="button" onClick={() => setReloadKey((n) => n + 1)}>
              Retry
            </button>
          </div>
        ) : null}

        {status === 'empty' ? <p className="bp-types__status">No bus passes available.</p> : null}

        {status === 'ready'
          ? passes.map((pass) => (
              <article
                key={pass.id}
                className="bp-types__card"
                style={{ borderLeftColor: pass.colorCode }}
              >
                <div className="bp-types__card-main">
                  <PassThumb
                    passId={pass.id}
                    image={pass.image}
                    name={pass.name}
                    colorCode={pass.colorCode}
                  />

                  <div className="bp-types__copy">
                    <div className="bp-types__name-wrap">
                      <h2 className="bp-types__name">{pass.name}</h2>
                      <InfoIcon />
                    </div>
                    <p className="bp-types__meta">
                      {pass.isRouteBased ? 'Route-based pass' : 'City pass'}
                      {pass.isCgg ? ' · CGG' : ''}
                    </p>
                  </div>
                </div>

                <div className="bp-types__card-foot">
                  <span className="bp-types__foot-label">View details &amp; apply</span>
                  <button
                    type="button"
                    className="bp-types__apply"
                    onClick={() => {
                      rememberSelectedPass(pass)
                      navigate(`/bus-pass/details?type=${encodeURIComponent(pass.id)}`)
                    }}
                  >
                    View &amp; Apply &gt;
                  </button>
                </div>
              </article>
            ))
          : null}
      </div>

      <div className="bp-types__actions">
        <button
          type="button"
          className="bp-types__my-passes"
          onClick={() => navigate('/bus-pass/my-passes')}
        >
          My Passes
        </button>
        <button type="button" className="bp-types__help" aria-label="Help">
          <HelpIcon />
          <span>Help</span>
        </button>
      </div>
    </div>
  )
}
