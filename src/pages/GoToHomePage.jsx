import { useLayoutEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { GOTO_HOME_PATH } from '../lib/appContext'
import {
  clearDeccanwoodRideReturn,
  peekDeccanwoodRideReturn,
} from '../features/deccanwood/lib/rideRedirect'

/**
 * Empty exit page for the native WebView.
 * Host app should intercept this URL and close the WebView / show native home.
 * Deccanwood pickup/drop rides return to the booking success page instead.
 */
export function GoToHomePage() {
  const navigate = useNavigate()
  const returnPath = peekDeccanwoodRideReturn()

  useLayoutEffect(() => {
    if (!returnPath) return
    clearDeccanwoodRideReturn()
    navigate(returnPath, { replace: true })
  }, [navigate, returnPath])

  return (
    <main
      data-mt-exit={returnPath ? undefined : 'gotohome'}
      data-path={returnPath ? undefined : GOTO_HOME_PATH}
      style={{
        margin: 0,
        minHeight: '100%',
        background: '#ffffff',
      }}
      aria-hidden="true"
    />
  )
}
