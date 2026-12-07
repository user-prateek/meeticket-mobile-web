import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import meeticketLogo from '../../assets/brands/meeticket.png'
import {
  fetchUserPassHistoryDetail,
  readOwnedPass,
  rememberOwnedPass,
  startBusPassRenewal,
} from '../../api/busPass'
import { BackIcon } from '../../components/icons'
import { useAppNavigate } from '../../hooks/useAppNavigate'
import './PassHistoryPage.css'

function isAbortError(err) {
  return (
    err?.name === 'AbortError' ||
    err?.cause?.name === 'AbortError' ||
    /aborted/i.test(String(err?.message || ''))
  )
}

export function PassHistoryPage() {
  const navigate = useAppNavigate()
  const [params] = useSearchParams()
  const passId = String(params.get('pass') || '').trim()

  const [pass, setPass] = useState(() => readOwnedPass(passId))
  const [renewing, setRenewing] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const cached = readOwnedPass(passId)
    if (cached) setPass(cached)
    if (!passId) return undefined

    const controller = new AbortController()
    fetchUserPassHistoryDetail(passId, { signal: controller.signal })
      .then((result) => {
        if (!result.pass) return
        setPass(result.pass)
        rememberOwnedPass(result.pass)
      })
      .catch((err) => {
        if (isAbortError(err)) return
        // Keep cached pass if detail call fails.
      })
    return () => controller.abort()
  }, [passId])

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
      <div className="bp-hist">
        <header className="bp-hist__header">
          <button
            type="button"
            className="bp-hist__back"
            onClick={() => navigate('/bus-pass/my-passes')}
            aria-label="Go back"
          >
            <BackIcon size={22} />
          </button>
          <h1 className="bp-hist__title">Pass History</h1>
          <img className="bp-hist__logo" src={meeticketLogo} alt="MeeTicket" />
        </header>
        <p className="bp-hist__empty">Pass not found. Open it from My Passes.</p>
      </div>
    )
  }

  return (
    <div className="bp-hist">
      <header className="bp-hist__header">
        <button
          type="button"
          className="bp-hist__back"
          onClick={() => navigate('/bus-pass/my-passes')}
          aria-label="Go back"
        >
          <BackIcon size={22} />
        </button>
        <h1 className="bp-hist__title">Pass History</h1>
        <img className="bp-hist__logo" src={meeticketLogo} alt="MeeTicket" />
      </header>

      <div className="bp-hist__body">
        <section className="bp-hist__summary">
          {pass.image ? <img src={pass.image} alt="" /> : <div className="bp-hist__thumb-fallback" />}
          <div>
            <h2>{pass.name}</h2>
            <p>{pass.ticketNo}</p>
            <p className="bp-hist__range">
              {pass.validFrom} → {pass.validTo}
            </p>
            <p className="bp-hist__range">
              Status: {pass.status === 'active' ? 'Active' : 'Expired'}
            </p>
          </div>
        </section>

        <h3 className="bp-hist__section-title">Pass details</h3>
        <ul className="bp-hist__list">
          <li className="bp-hist__item">
            <div className="bp-hist__item-top">
              <strong>Holder</strong>
            </div>
            <p>{pass.holderName}</p>
          </li>
          <li className="bp-hist__item">
            <div className="bp-hist__item-top">
              <strong>Pass ID</strong>
            </div>
            <p>{pass.idNo}</p>
          </li>
          <li className="bp-hist__item">
            <div className="bp-hist__item-top">
              <strong>Application</strong>
            </div>
            <p>{pass.applicationNo}</p>
          </li>
        </ul>

        {error ? (
          <p className="bp-hist__error" role="alert">
            {error}
          </p>
        ) : null}
      </div>

      <footer className="bp-hist__footer">
        <button
          type="button"
          className="bp-hist__cta bp-hist__cta--ghost"
          onClick={() => navigate(`/bus-pass/card?pass=${encodeURIComponent(pass.id)}`)}
        >
          View Pass Card
        </button>
        <button
          type="button"
          className="bp-hist__cta"
          disabled={renewing || !pass.passTypeId}
          onClick={onRenew}
        >
          {renewing ? 'Starting…' : 'Renew Pass'}
        </button>
      </footer>
    </div>
  )
}
