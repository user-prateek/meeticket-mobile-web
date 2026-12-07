import { useEffect, useMemo, useState } from 'react'
import meeticketLogo from '../../assets/brands/meeticket.png'
import {
  fetchUserPassHistory,
  getBusPassBearerToken,
  rememberOwnedPass,
} from '../../api/busPass'
import { BackIcon } from '../../components/icons'
import { useAppNavigate } from '../../hooks/useAppNavigate'
import { useAppSession } from '../../hooks/useAppSession'
import { parseUserQuery } from '../../lib/userContext'
import { PassThumb } from './PassThumb'
import './MyPassesPage.css'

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

export function MyPassesPage() {
  const navigate = useAppNavigate()
  const { user } = useAppSession()
  const mbt = resolveMbt(user)
  const [tab, setTab] = useState('active')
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
          setError('Missing mbt — open as /bus-pass?mbt=<token>&user_id=<id>')
          setStatus('error')
        }
      }, 1500)
      return () => window.clearTimeout(timer)
    }

    const controller = new AbortController()
    setStatus('loading')
    setError('')

    fetchUserPassHistory({ signal: controller.signal })
      .then((result) => {
        setPasses(result.passes)
        setStatus(result.passes.length ? 'ready' : 'empty')
      })
      .catch((err) => {
        if (isAbortError(err)) return
        setError(err?.message || 'Could not load your passes')
        setStatus('error')
      })

    return () => controller.abort()
  }, [mbt, reloadKey, user])

  const filtered = useMemo(
    () => passes.filter((p) => (tab === 'active' ? p.status === 'active' : p.status === 'expired')),
    [passes, tab],
  )

  function openPass(pass) {
    rememberOwnedPass(pass)
    navigate(`/bus-pass/history?pass=${encodeURIComponent(pass.id)}`)
  }

  return (
    <div className="bp-mine">
      <header className="bp-mine__header">
        <button
          type="button"
          className="bp-mine__back"
          onClick={() => navigate('/bus-pass')}
          aria-label="Go back"
        >
          <BackIcon size={22} />
        </button>
        <h1 className="bp-mine__title">My Passes</h1>
        <img className="bp-mine__logo" src={meeticketLogo} alt="MeeTicket" />
      </header>

      <div className="bp-mine__tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'active'}
          className={tab === 'active' ? 'is-active' : ''}
          onClick={() => setTab('active')}
        >
          Active Passes
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'expired'}
          className={tab === 'expired' ? 'is-active' : ''}
          onClick={() => setTab('expired')}
        >
          Expired
        </button>
      </div>

      <div className="bp-mine__list">
        {status === 'loading' ? <p className="bp-mine__empty">Loading your passes…</p> : null}

        {status === 'error' ? (
          <div className="bp-mine__empty" role="alert">
            <p>{error}</p>
            <button type="button" className="bp-mine__retry" onClick={() => setReloadKey((n) => n + 1)}>
              Retry
            </button>
          </div>
        ) : null}

        {status === 'empty' ? <p className="bp-mine__empty">No passes found.</p> : null}

        {status === 'ready' && filtered.length === 0 ? (
          <p className="bp-mine__empty">No {tab} passes yet.</p>
        ) : null}

        {status === 'ready'
          ? filtered.map((item) => (
              <button
                key={item.id}
                type="button"
                className="bp-mine__card"
                onClick={() => openPass(item)}
              >
                <PassThumb
                  passId={item.passTypeId || item.id}
                  image={item.image}
                  name={item.name}
                  colorCode={item.colorCode}
                />
                <div className="bp-mine__copy">
                  <div className="bp-mine__row">
                    <h2>{item.name}</h2>
                    <span className={`bp-mine__status is-${item.status}`}>
                      {item.status === 'active' ? 'Active' : 'Expired'}
                    </span>
                  </div>
                  <p className="bp-mine__ticket">{item.ticketNo}</p>
                  <p className="bp-mine__dates">
                    {item.validFrom} → {item.validTo}
                  </p>
                </div>
              </button>
            ))
          : null}
      </div>
    </div>
  )
}
