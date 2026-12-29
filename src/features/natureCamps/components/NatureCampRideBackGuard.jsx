import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { peekDeccanwoodRideReturn } from '../../deccanwood/lib/rideRedirect'
import { clearNatureCampRideReturn, peekNatureCampRideReturn } from '../lib/natureCampRideReturn'

/** Sends the /ride back action to the park booking success page. */
export function NatureCampRideBackGuard() {
  const { pathname } = useLocation()
  const navigate = useNavigate()

  useEffect(() => {
    if (pathname.startsWith('/deccanwood-view')) {
      clearNatureCampRideReturn()
      return undefined
    }
    if (pathname !== '/ride' || peekDeccanwoodRideReturn()) return undefined
    const returnPath = peekNatureCampRideReturn()
    if (!returnPath) return undefined

    function onClick(event) {
      const target = event.target
      if (!(target instanceof Element)) return
      const button = target.closest('.mt-ride__icon-btn[aria-label="Go back"]')
      if (!button) return
      event.preventDefault()
      event.stopPropagation()
      clearNatureCampRideReturn()
      navigate(returnPath, { replace: true })
    }

    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [pathname, navigate])

  return null
}
