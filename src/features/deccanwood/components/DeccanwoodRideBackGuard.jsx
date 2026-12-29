import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  clearDeccanwoodRideReturn,
  peekDeccanwoodRideReturn,
} from '../lib/rideRedirect'

/**
 * RidePage back currently goes to /gotohome. When the ride was opened from
 * Deccanwood, send that back action to the success page without editing RidePage.
 */
export function DeccanwoodRideBackGuard() {
  const location = useLocation()
  const navigate = useNavigate()

  useEffect(() => {
    if (location.pathname !== '/ride') return undefined
    const returnPath = peekDeccanwoodRideReturn()
    if (!returnPath) return undefined

    function onClick(event) {
      const target = event.target
      if (!(target instanceof Element)) return
      const button = target.closest('.mt-ride__icon-btn[aria-label="Go back"]')
      if (!button) return
      event.preventDefault()
      event.stopPropagation()
      clearDeccanwoodRideReturn()
      navigate(returnPath, { replace: true })
    }

    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [location.pathname, navigate])

  return null
}
