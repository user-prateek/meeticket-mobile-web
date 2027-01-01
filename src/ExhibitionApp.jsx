import { Suspense, lazy, useEffect } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useSetAtom } from 'jotai'
import { AlertHost } from './components/Alert'
import { MobileShell } from './components/MobileShell'
import { captureAppContextFromSearch } from './lib/appContext'
import {
  EXHIBITION_PAYMENT,
  EXHIBITION_PAYMENT_CALLBACK,
  EXHIBITION_PAYMENT_CHECKOUT,
  EXHIBITION_PAYMENT_FAILED,
  EXHIBITION_ROOT,
  EXHIBITION_SUCCESS,
  EXHIBITION_TICKETS,
} from './lib/exhibitionPaths'
import { captureUserFromSearch } from './lib/userContext'
import { appContextAtom, userAtom } from './store/journey'
import './index.css'

const ExhibitionPage = lazy(() =>
  import('./features/exhibition/ExhibitionPage').then((m) => ({ default: m.ExhibitionPage })),
)
const ExhibitionSuccessPage = lazy(() =>
  import('./features/exhibition/ExhibitionSuccessPage').then((m) => ({
    default: m.ExhibitionSuccessPage,
  })),
)
const ExhibitionTicketsPage = lazy(() =>
  import('./features/exhibition/ExhibitionTicketsPage').then((m) => ({
    default: m.ExhibitionTicketsPage,
  })),
)
const PaymentPage = lazy(() =>
  import('./pages/PaymentPage').then((m) => ({ default: m.PaymentPage })),
)
const PaymentCheckoutPage = lazy(() =>
  import('./pages/PaymentCheckoutPage').then((m) => ({ default: m.PaymentCheckoutPage })),
)
const PaymentCallbackPage = lazy(() =>
  import('./pages/PaymentCallbackPage').then((m) => ({ default: m.PaymentCallbackPage })),
)
const PaymentFailedPage = lazy(() =>
  import('./pages/PaymentFailedPage').then((m) => ({ default: m.PaymentFailedPage })),
)
const GoToHomePage = lazy(() =>
  import('./pages/GoToHomePage').then((m) => ({ default: m.GoToHomePage })),
)

function ExhibitionSessionSync() {
  const location = useLocation()
  const setUser = useSetAtom(userAtom)
  const setAppContext = useSetAtom(appContextAtom)

  useEffect(() => {
    setAppContext(captureAppContextFromSearch(location.search))
    const storedUser = captureUserFromSearch(location.search)
    if (storedUser) setUser(storedUser)
  }, [location.search, setAppContext, setUser])

  return null
}

function Fallback() {
  return (
    <div
      style={{
        minHeight: '100dvh',
        background: '#f1f1f1',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: '#6b7280',
        fontSize: 14,
        fontWeight: 600,
      }}
      role="status"
    >
      Loading…
    </div>
  )
}

/** Standalone exhibition SPA — routes under `/exhibition/*`; Vite base → `/exhibition/assets`. */
export default function ExhibitionApp() {
  return (
    <>
      <ExhibitionSessionSync />
      <AlertHost />
      <Suspense fallback={<Fallback />}>
        <Routes>
          <Route path={EXHIBITION_PAYMENT_CHECKOUT} element={<PaymentCheckoutPage />} />
          <Route path={EXHIBITION_PAYMENT_CALLBACK} element={<PaymentCallbackPage />} />
          <Route path="/gotohome" element={<GoToHomePage />} />
          <Route
            path="*"
            element={
              <MobileShell>
                <Suspense fallback={<Fallback />}>
                  <Routes>
                    <Route path={EXHIBITION_ROOT} element={<ExhibitionPage />} />
                    <Route path={EXHIBITION_TICKETS} element={<ExhibitionTicketsPage />} />
                    <Route path={EXHIBITION_PAYMENT} element={<PaymentPage />} />
                    <Route path={EXHIBITION_PAYMENT_FAILED} element={<PaymentFailedPage />} />
                    <Route path={EXHIBITION_SUCCESS} element={<ExhibitionSuccessPage />} />
                    <Route path="*" element={<Navigate to={EXHIBITION_ROOT} replace />} />
                  </Routes>
                </Suspense>
              </MobileShell>
            }
          />
        </Routes>
      </Suspense>
    </>
  )
}
