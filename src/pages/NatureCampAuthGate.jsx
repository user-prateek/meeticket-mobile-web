import { useEffect, useLayoutEffect, useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Header } from '../components/Header'
import { validateParkAuthToken } from '../features/natureCamps/api/parkApi'
import { captureNatureCampTrip } from '../features/natureCamps/lib/natureCampPlace'
import {
  PARK_SESSION_EXPIRED_EVENT,
  isJwtExpired,
  loadParkAuth,
  rememberIncomingParkAuth,
  resolveParkAuthToken,
} from '../features/natureCamps/lib/parkAuthSession'
import './DeccanwoodAuthGate.css'

export function NatureCampAuthGate() {
  const navigate = useNavigate()
  const location = useLocation()
  const [phase, setPhase] = useState('checking')
  const [error, setError] = useState('')

  useLayoutEffect(() => {
    rememberIncomingParkAuth(location.search)
    captureNatureCampTrip(location.search)
  }, [location.search])

  useEffect(() => {
    let cancelled = false
    async function initialize() {
      const token = resolveParkAuthToken(location.search)
      if (!token) {
        if (!cancelled) {
          setError('Park authentication is required. Please reopen Forest Safari from the MeeTicket app.')
          setPhase('blocked')
        }
        return
      }
      if (loadParkAuth()?.token === token && !isJwtExpired(token)) {
        setError('')
        setPhase('ready')
        return
      }
      setPhase('checking')
      const result = await validateParkAuthToken(token)
      if (cancelled) return
      if (result.ok) {
        setError('')
        setPhase('ready')
        return
      }
      setError(result.message)
      setPhase(result.reason === 'expired' ? 'expired' : 'blocked')
    }
    initialize()
    return () => {
      cancelled = true
    }
  }, [location.search])

  useEffect(() => {
    function onExpired() {
      setError('Park session expired. Please reopen from the MeeTicket app.')
      setPhase('expired')
    }
    window.addEventListener(PARK_SESSION_EXPIRED_EVENT, onExpired)
    return () => window.removeEventListener(PARK_SESSION_EXPIRED_EVENT, onExpired)
  }, [])

  if (phase === 'ready') return <Outlet />

  return (
    <section className="dw-auth">
      <Header
        title={phase === 'checking' ? 'Nature Camps' : 'Access denied'}
        onBack={() => navigate('/deccanwood-view')}
      />
      <div className="dw-auth__body">
        {phase === 'checking' ? (
          <p className="dw-auth__status" role="status">
            Opening park booking…
          </p>
        ) : (
          <p className="dw-auth__lead">{error}</p>
        )}
      </div>
    </section>
  )
}
