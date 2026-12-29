import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Header } from '../components/Header'
import {
  AUTH_DENIED_MESSAGE,
  AUTH_EXPIRED_MESSAGE,
  AUTH_REQUIRED_MESSAGE,
  resolveDeccanwoodAuthToken,
  validateDeccanwoodToken,
} from '../features/deccanwood/lib/deccanwoodAuth'
import {
  clearDeccanwoodAuth,
  clearIncomingDeccanAuth,
  loadDeccanwoodAuth,
  rememberIncomingDeccanAuth,
  SESSION_EXPIRED_EVENT,
} from '../features/deccanwood/lib/authSession'
import { leaveDeccanwood } from '../features/deccanwood/lib/nativeBridge'
import { captureDeccanwoodTripFromSearch } from '../features/deccanwood/lib/tripContext'
import { rememberIncomingParkAuth } from '../features/natureCamps/lib/parkAuthSession'
import './DeccanwoodAuthGate.css'

function isHubPath(pathname) {
  return pathname === '/deccanwood-view' || pathname === '/deccanwood-view/'
}

export function DeccanwoodAuthGate() {
  const navigate = useNavigate()
  const location = useLocation()
  const [phase, setPhase] = useState('checking')
  const [error, setError] = useState('')
  const verifiedTokenRef = useRef('')
  const failedTokenRef = useRef('')
  const failureReasonRef = useRef('')

  useLayoutEffect(() => {
    rememberIncomingDeccanAuth(location.search)
    rememberIncomingParkAuth(location.search)
    captureDeccanwoodTripFromSearch(location.search)
  }, [location.search])

  useEffect(() => {
    let cancelled = false

    async function initialize() {
      const token = resolveDeccanwoodAuthToken(location.search)

      if (!token) {
        if (failureReasonRef.current) {
          if (!cancelled) {
            setError(
              failureReasonRef.current === 'expired' ? AUTH_EXPIRED_MESSAGE : AUTH_DENIED_MESSAGE,
            )
            setPhase(failureReasonRef.current === 'expired' ? 'expired' : 'blocked')
          }
          return
        }
        if (!cancelled) {
          setError('')
          setPhase(isHubPath(location.pathname) ? 'guest' : 'blocked')
          if (!isHubPath(location.pathname)) setError(AUTH_REQUIRED_MESSAGE)
        }
        return
      }

      if (verifiedTokenRef.current === token && loadDeccanwoodAuth()?.token === token) {
        if (!cancelled) {
          setError('')
          setPhase('ready')
        }
        return
      }

      if (failedTokenRef.current === token && failureReasonRef.current) {
        if (!cancelled) {
          setError(
            failureReasonRef.current === 'expired' ? AUTH_EXPIRED_MESSAGE : AUTH_DENIED_MESSAGE,
          )
          setPhase(failureReasonRef.current === 'expired' ? 'expired' : 'blocked')
        }
        return
      }

      setPhase('checking')
      setError('')
      const result = await validateDeccanwoodToken(token)
      if (cancelled) return
      clearIncomingDeccanAuth()
      if (result.ok) {
        verifiedTokenRef.current = result.token
        failedTokenRef.current = ''
        failureReasonRef.current = ''
        setPhase('ready')
        return
      }
      clearDeccanwoodAuth()
      verifiedTokenRef.current = ''
      failedTokenRef.current = token
      failureReasonRef.current = result.reason === 'expired' ? 'expired' : 'invalid'
      setError(result.message)
      setPhase(result.reason === 'expired' ? 'expired' : 'blocked')
    }

    initialize()
    return () => {
      cancelled = true
    }
  }, [location.pathname, location.search])

  useEffect(() => {
    function onExpired() {
      clearIncomingDeccanAuth()
      verifiedTokenRef.current = ''
      failureReasonRef.current = 'expired'
      setError(AUTH_EXPIRED_MESSAGE)
      setPhase('expired')
    }
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired)
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired)
  }, [])

  function onBack() {
    leaveDeccanwood(navigate)
  }

  if (phase === 'ready' && loadDeccanwoodAuth()?.token) return <Outlet />
  if (phase === 'guest' && isHubPath(location.pathname)) return <Outlet />

  const title =
    phase === 'expired'
      ? 'Session expired'
      : phase === 'checking'
        ? 'Forest Safari'
        : phase === 'guest' || error === AUTH_REQUIRED_MESSAGE
          ? 'Forest Safari'
          : 'Access denied'

  return (
    <section className="dw-auth">
      <Header title={title} onBack={onBack} />
      <div className="dw-auth__body">
        {phase === 'checking' ? (
          <p className="dw-auth__status" role="status">
            Opening Forest Safari…
          </p>
        ) : (
          <>
            <p className="dw-auth__lead">{error || AUTH_DENIED_MESSAGE}</p>
            <p className="dw-auth__status">{AUTH_REQUIRED_MESSAGE}</p>
          </>
        )}
      </div>
    </section>
  )
}
