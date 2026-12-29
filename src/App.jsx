import { lazy, Suspense, useEffect, useLayoutEffect } from 'react'
import { useSetAtom } from 'jotai'
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { DeccanwoodAuthGate } from './pages/DeccanwoodAuthGate'
import { DeccanwoodRideBackGuard } from './features/deccanwood/components/DeccanwoodRideBackGuard'
import { NatureCampRideBackGuard } from './features/natureCamps/components/NatureCampRideBackGuard'
import { AlertHost } from './components/Alert'
import { MobileShell } from './components/MobileShell'
import { BookingsSkeleton, JourneySkeleton } from './components/skeletons/PageSkeleton'
import { captureAppContextFromSearch } from './lib/appContext'
import { completeOlaOauthReturn, saveOlaUserToken } from './hooks/useOlaUserToken'
import { captureUserFromSearch, persistUserPatch, searchWithEntryUserId } from './lib/userContext'
import {
  captureOlaCallbackUrl,
  clearBootOlaCallback,
  olaCallbackHref,
  parseOlaOauthCallback,
  peekOlaOauthReturn,
  readOlaHashCallback,
  stripOlaOauthSearch,
} from './lib/olaOauth'
import { sessionStrippedSearch } from './lib/sessionParams'
import { rememberIncomingParkAuth } from './features/natureCamps/lib/parkAuthSession'
import {
  captureJourneyModeFromSearch,
  demoJourneyPath,
  getCapturedJourneyMode,
  hasRequiredTripParams,
} from './lib/tripQuery'
import {
  clearOlaAuthTestReturn,
  parseOlaAuthTestReturn,
  peekOlaAuthTestMobile,
  peekOlaAuthTestReturn,
} from './lib/olaAuthTest'
import {
  captureShowCabFromSearch,
  getShowCab,
  isShowCabAllowedForMode,
  persistShowCab,
} from './lib/showCab'
import { showAlertAtom } from './store/alert'
import { appContextAtom, olaAccessTokenAtom, showCabAtom, userAtom } from './store/journey'
import { BookingsPage } from './pages/BookingsPage'
import { JourneyPage } from './pages/JourneyPage'

/** Non-entry screens — deferred so WebView FCP stays on journey/bookings. */
const CabPage = lazy(() => import('./pages/CabPage').then((m) => ({ default: m.CabPage })))
const RidePage = lazy(() => import('./pages/RidePage').then((m) => ({ default: m.RidePage })))
const GoToHomePage = lazy(() =>
  import('./pages/GoToHomePage').then((m) => ({ default: m.GoToHomePage })),
)
const JourneyDetailPage = lazy(() =>
  import('./pages/JourneyDetailPage').then((m) => ({ default: m.JourneyDetailPage })),
)
const PaymentBookingFailedPage = lazy(() =>
  import('./pages/PaymentBookingFailedPage').then((m) => ({
    default: m.PaymentBookingFailedPage,
  })),
)
const PaymentCallbackPage = lazy(() =>
  import('./pages/PaymentCallbackPage').then((m) => ({ default: m.PaymentCallbackPage })),
)
const PaymentCheckoutPage = lazy(() =>
  import('./pages/PaymentCheckoutPage').then((m) => ({ default: m.PaymentCheckoutPage })),
)
const PaymentFailedPage = lazy(() =>
  import('./pages/PaymentFailedPage').then((m) => ({ default: m.PaymentFailedPage })),
)
const PaymentPage = lazy(() =>
  import('./pages/PaymentPage').then((m) => ({ default: m.PaymentPage })),
)
const SuccessPage = lazy(() =>
  import('./pages/SuccessPage').then((m) => ({ default: m.SuccessPage })),
)
const LiveTrackingPage = lazy(() =>
  import('./features/tracking/LiveTrackingPage').then((m) => ({ default: m.LiveTrackingPage })),
)
const MapOpenPage = lazy(() =>
  import('./pages/MapOpenPage').then((m) => ({ default: m.MapOpenPage })),
)
const OlaAuthPage = lazy(() =>
  import('./pages/OlaAuthPage').then((m) => ({ default: m.OlaAuthPage })),
)
const BusTicketStopsPage = lazy(() =>
  import('./features/busTicket/BusTicketStopsPage').then((m) => ({ default: m.BusTicketStopsPage })),
)
const BusTicketSummaryPage = lazy(() =>
  import('./features/busTicket/BusTicketSummaryPage').then((m) => ({
    default: m.BusTicketSummaryPage,
  })),
)
const BusOptionsPage = lazy(() =>
  import('./features/busRoutes/RoutesPage').then((m) => ({ default: m.RoutesPage })),
)
const BusRoutePage = lazy(() =>
  import('./features/busRoutes/RouteDetailPage').then((m) => ({ default: m.RouteDetailPage })),
)
const BusSummaryPage = lazy(() =>
  import('./features/busRoutes/JourneySummaryPage').then((m) => ({ default: m.JourneySummaryPage })),
)
const BusTicketPage = lazy(() =>
  import('./features/busRoutes/JourneyTicketPage').then((m) => ({ default: m.JourneyTicketPage })),
)
const BusPassDetailsPage = lazy(() =>
  import('./features/busPass/PassDetailsPage').then((m) => ({ default: m.PassDetailsPage })),
)
const BusPassTypesPage = lazy(() =>
  import('./features/busPass/PassTypesPage').then((m) => ({ default: m.PassTypesPage })),
)
const BusPassApplyPage = lazy(() =>
  import('./features/busPass/PassApplyPage').then((m) => ({ default: m.PassApplyPage })),
)
const BusPassSummaryPage = lazy(() =>
  import('./features/busPass/PassSummaryPage').then((m) => ({ default: m.PassSummaryPage })),
)
const BusPassPaymentPage = lazy(() =>
  import('./features/busPass/PassPaymentPage').then((m) => ({ default: m.PassPaymentPage })),
)
const BusPassSuccessPage = lazy(() =>
  import('./features/busPass/PassSuccessPage').then((m) => ({ default: m.PassSuccessPage })),
)
const BusPassMyPassesPage = lazy(() =>
  import('./features/busPass/MyPassesPage').then((m) => ({ default: m.MyPassesPage })),
)
const BusPassHistoryPage = lazy(() =>
  import('./features/busPass/PassHistoryPage').then((m) => ({ default: m.PassHistoryPage })),
)
const BusPassCardPage = lazy(() =>
  import('./features/busPass/PassCardPage').then((m) => ({ default: m.PassCardPage })),
)
const WalkerPassTypesPage = lazy(() =>
  import('./features/walkerPass/WalkerPassTypesPage').then((m) => ({
    default: m.WalkerPassTypesPage,
  })),
)
const WalkerPassDetailsPage = lazy(() =>
  import('./features/walkerPass/WalkerPassDetailsPage').then((m) => ({
    default: m.WalkerPassDetailsPage,
  })),
)
const WalkerPassApplyPage = lazy(() =>
  import('./features/walkerPass/WalkerPassApplyPage').then((m) => ({
    default: m.WalkerPassApplyPage,
  })),
)
const WalkerPassPaymentPage = lazy(() =>
  import('./features/walkerPass/WalkerPassPaymentPage').then((m) => ({
    default: m.WalkerPassPaymentPage,
  })),
)
const WalkerPassSuccessPage = lazy(() =>
  import('./features/walkerPass/WalkerPassSuccessPage').then((m) => ({
    default: m.WalkerPassSuccessPage,
  })),
)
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
const DeccanwoodWebView = lazy(() => import('./pages/DeccanwoodWebView').then((m) => ({ default: m.DeccanwoodWebView })),)
const PackagesPage = lazy(() =>import('./pages/PackagesPage').then((m) => ({ default: m.PackagesPage })),)
const ForestCalendarPage = lazy(() =>import('./pages/ForestCalendarPage').then((m) => ({ default: m.ForestCalendarPage })),)
const ForestPackageDetailPage = lazy(() =>import('./pages/ForestPackageDetailPage').then((m) => ({default: m.ForestPackageDetailPage,})),)
const ForestContactPage = lazy(() =>import('./pages/ForestContactPage').then((m) => ({ default: m.ForestContactPage })),)
const ForestPaymentPage = lazy(() =>import('./pages/ForestPaymentPage').then((m) => ({ default: m.ForestPaymentPage })),)
const ForestSuccessPage = lazy(() =>import('./pages/ForestSuccessPage').then((m) => ({ default: m.ForestSuccessPage })),)
const ForestRideLocationPage = lazy(() =>
  import('./pages/ForestRideLocationPage').then((m) => ({ default: m.ForestRideLocationPage })),
)
const NatureCampAuthGate = lazy(() => import('./pages/NatureCampAuthGate').then((m) => ({ default: m.NatureCampAuthGate })),)
const NatureCampCalendarPage = lazy(() => import('./pages/NatureCampCalendarPage').then((m) => ({ default: m.NatureCampCalendarPage })),)
const NatureCampRideLocationPage = lazy(() => import('./pages/NatureCampRideLocationPage').then((m) => ({ default: m.NatureCampRideLocationPage,})),)
const NatureCampBookPage = lazy(() => import('./pages/NatureCampBookPage').then((m) => ({ default: m.NatureCampBookPage })),)
const NatureCampPaymentPage = lazy(() => import('./pages/NatureCampPaymentPage').then((m) => ({ default: m.NatureCampPaymentPage })),)
const NatureCampSuccessPage = lazy(() => import('./pages/NatureCampSuccessPage').then((m) => ({ default: m.NatureCampSuccessPage })),)
const NatureCampTicketPage = lazy(() => import('./pages/NatureCampTicketPage').then((m) => ({ default: m.NatureCampTicketPage })),)

function RouteFallback() {
  const path = useLocation().pathname
  if (path.startsWith('/bookings')) return <BookingsSkeleton />
  if (
    path.startsWith('/bus-pass') ||
    path.startsWith('/walker-pass') ||
    path.startsWith('/exhibition')
  ) {
    return (
      <div
        style={{ minHeight: '100%', background: '#f1f1f1' }}
        role="status"
        aria-label="Loading"
      />
    )
  }
  if (path.startsWith('/ride')) {
    return (
      <div
        style={{ minHeight: '100dvh', background: '#f1f1f1' }}
        role="status"
        aria-label="Loading"
      />
    )
  }
  if (path.startsWith('/cab')) {
    return (
      <div className="mt-success-loading" role="status">
        <p>Loading cab options…</p>
      </div>
    )
  }
  if (path.startsWith('/payment') || path.startsWith('/exhibition/payment')) {
    return (
      <div
        style={{
          minHeight: '100dvh',
          background: '#f0f1f3',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#6b7280',
          fontSize: 14,
          fontWeight: 600,
        }}
        role="status"
      >
        Preparing payment…
      </div>
    )
  }
  if (path.startsWith('/deccanwood-view') || path.startsWith('/nature-camps')) {
    return (
      <div
        style={{
          minHeight: '100dvh',
          background: '#f5f6f8',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#6b7280',
          fontSize: 14,
          fontWeight: 600,
        }}
        role="status"
      >
        Loading Forest Safari…
      </div>
    )
  }
  return <JourneySkeleton />
}

function olaUserTokenFromSearch(search = '') {
  const raw = String(search || '')
  const params = new URLSearchParams(raw.startsWith('?') ? raw.slice(1) : raw)
  return String(params.get('ola_access_token') || params.get('access_token') || '').trim()
}

/** Capture WebView credentials; strip secrets from the URL; keep/re-attach `user_id`. */
function AppContextSync() {
  const location = useLocation()
  const navigate = useNavigate()
  const setUser = useSetAtom(userAtom)
  const setAppContext = useSetAtom(appContextAtom)
  const setShowCab = useSetAtom(showCabAtom)
  const setOlaAccessToken = useSetAtom(olaAccessTokenAtom)
  const showAlert = useSetAtom(showAlertAtom)

  useLayoutEffect(() => {
    if (parseOlaOauthCallback(location.hash)?.accessToken) return
    const token = olaUserTokenFromSearch(location.search)
    if (!token) return
    const params = new URLSearchParams(
      location.search.startsWith('?') ? location.search.slice(1) : location.search,
    )
    const expiresIn = Number(params.get('expires_in'))
    const expiresAt =
      Number.isFinite(expiresIn) && expiresIn > 0 ? Date.now() + expiresIn * 1000 : null
    const storedUser = saveOlaUserToken(token, {
      expiresIn: Number.isFinite(expiresIn) && expiresIn > 0 ? expiresIn : null,
      expiresAt,
    })
    setOlaAccessToken({
      accessToken: token,
      expiresIn: storedUser?.olaExpiresIn ?? null,
      expiresAt: storedUser?.olaTokenExpiresAt ?? null,
    })
    setUser(storedUser)
  }, [location.hash, location.search, setOlaAccessToken, setUser])

  useEffect(() => {
    const appContext = captureAppContextFromSearch(location.search)
    setAppContext(appContext)
    rememberIncomingParkAuth(location.search)
    captureJourneyModeFromSearch(location.search)
    // Journey-only: `/journey?sc=1` on, trip entry without sc=1 off. Never used by /ride.
    captureShowCabFromSearch(location.pathname, location.search)

    let storedUser = captureUserFromSearch(location.search)
    const hashCallback = readOlaHashCallback(location)
    const liveReturn = peekOlaOauthReturn()
    const callbackMobile = liveReturn?.mobile || peekOlaAuthTestMobile()
    if (callbackMobile && !storedUser?.mobile) {
      storedUser = persistUserPatch({ mobile: callbackMobile })
    }
    // OAuth return may restore cab only on bare /journey (no trip coords). Never override a
    // fresh search URL that omitted sc=1 — that was re-showing the checkbox incorrectly.
    const onJourneyProduct =
      location.pathname === '/journey' || location.pathname === '/journey-detail'
    if (
      liveReturn?.showCab &&
      onJourneyProduct &&
      isShowCabAllowedForMode(getCapturedJourneyMode()) &&
      !hasRequiredTripParams(location.search)
    ) {
      persistShowCab(true)
    }
    setShowCab(getShowCab())
    if (storedUser) setUser(storedUser)

    if (hashCallback.isCallback) {
      captureOlaCallbackUrl(olaCallbackHref() || window.location.href)
      if (!hashCallback.parsed?.accessToken) {
        clearBootOlaCallback()
        showAlert({ msg: 'Ola did not return an access token.', error: true })
        return undefined
      }
      let cancelled = false
      completeOlaOauthReturn(hashCallback.parsed)
        .then((target) => {
          if (cancelled || !target?.pathname) return
          clearBootOlaCallback()
          navigate(
            { pathname: target.pathname, search: target.search, hash: target.hash || '' },
            { replace: true },
          )
        })
        .catch((error) => {
          if (cancelled) return
          clearBootOlaCallback()
          showAlert({
            msg: error?.message || 'Could not save the Ola token.',
            error: true,
          })
        })
      return () => {
        cancelled = true
      }
    }

    if (location.pathname === '/journey' && !hasRequiredTripParams(location.search)) {
      const saved = peekOlaAuthTestReturn()
      const bounce = parseOlaAuthTestReturn(saved)
      if (bounce) {
        navigate({ pathname: bounce.pathname, search: bounce.search, hash: '' }, { replace: true })
        clearOlaAuthTestReturn()
        return
      }
    }

    // Strip session-only secrets; keep / re-attach `user_id` from in-memory entry cache.
    const cleanedSearch = searchWithEntryUserId(
      sessionStrippedSearch(
        stripOlaOauthSearch(location.search.startsWith('?') ? location.search : `?${location.search}`),
      ),
    )
    const currentSearch = location.search.startsWith('?')
      ? location.search.slice(1)
      : location.search
    const hashNeedsClear = Boolean(hashCallback.isCallback && location.hash)

    if (cleanedSearch !== currentSearch || hashNeedsClear) {
      navigate(
        { pathname: location.pathname, search: cleanedSearch, hash: '' },
        { replace: true },
      )
    }
  }, [location.hash, location.pathname, location.search, navigate, setAppContext, setShowCab, setUser, showAlert])

  return null
}

/** Keep a hash callback on `/` from being replaced before it is read. Ola's callback is `/journey#access_token=…`. */
function HomeRoute() {
  const location = useLocation()
  if (readOlaHashCallback(location).isCallback) return <RouteFallback />
  return <Navigate to={demoJourneyPath()} replace />
}

export default function App() {
  return (
    <>
      <AppContextSync />
      <DeccanwoodRideBackGuard />
      <NatureCampRideBackGuard />
      <AlertHost />
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          {/* Bare pages for Paytm checkout / callback (no mobile chrome). */}
          <Route path="/payment/checkout" element={<PaymentCheckoutPage />} />
          <Route path="/payment/callback" element={<PaymentCallbackPage />} />
          <Route path="/exhibition/payment/checkout" element={<PaymentCheckoutPage />} />
          <Route path="/exhibition/payment/callback" element={<PaymentCallbackPage />} />
          <Route path="/map-open" element={<MapOpenPage />} />
          <Route path="/ola_auth" element={<OlaAuthPage />} />
          <Route
            path="*"
            element={
              <MobileShell>
                <Suspense fallback={<RouteFallback />}>
                  <Routes>
                    <Route path="/journey" element={<JourneyPage />} />
                    <Route path="/journey-detail" element={<JourneyDetailPage />} />
                    <Route path="/payment" element={<PaymentPage />} />
                    <Route path="/payment/failed" element={<PaymentFailedPage />} />
                    <Route path="/payment/booking-failed" element={<PaymentBookingFailedPage />} />
                    <Route path="/ride" element={<RidePage />} />
                    <Route path="/cab" element={<CabPage />} />
                    <Route path="/live-tracking" element={<LiveTrackingPage />} />
                    <Route path="/bookings" element={<BookingsPage />} />
                    <Route path="/bus" element={<BusTicketStopsPage />} />
                    <Route path="/livebus" element={<BusOptionsPage />} />
                    <Route path="/livebus/route" element={<BusRoutePage />} />
                    <Route path="/livebus/summary" element={<BusSummaryPage />} />
                    <Route path="/livebus/ticket" element={<BusTicketPage />} />
                    <Route path="/bus-pass" element={<BusPassTypesPage />} />
                    <Route path="/bus-pass/details" element={<BusPassDetailsPage />} />
                    <Route path="/bus-pass/apply" element={<BusPassApplyPage />} />
                    <Route path="/bus-pass/summary" element={<BusPassSummaryPage />} />
                    <Route path="/bus-pass/payment" element={<BusPassPaymentPage />} />
                    <Route path="/bus-pass/success" element={<BusPassSuccessPage />} />
                    <Route path="/bus-pass/my-passes" element={<BusPassMyPassesPage />} />
                    <Route path="/bus-pass/history" element={<BusPassHistoryPage />} />
                    <Route path="/bus-pass/card" element={<BusPassCardPage />} />
                    <Route path="/walker-pass" element={<WalkerPassTypesPage />} />
                    <Route path="/walker-pass/details" element={<WalkerPassDetailsPage />} />
                    <Route path="/walker-pass/apply" element={<WalkerPassApplyPage />} />
                    <Route path="/walker-pass/payment" element={<WalkerPassPaymentPage />} />
                    <Route path="/walker-pass/success" element={<WalkerPassSuccessPage />} />
                    <Route path="/exhibition" element={<ExhibitionPage />} />
                    <Route path="/exhibition/tickets" element={<ExhibitionTicketsPage />} />
                    <Route path="/exhibition/payment" element={<PaymentPage />} />
                    <Route path="/exhibition/payment/failed" element={<PaymentFailedPage />} />
                    <Route path="/exhibition/success" element={<ExhibitionSuccessPage />} />
                    <Route path="/bus/summary" element={<BusTicketSummaryPage />} />
                    <Route path="/deccanwood-view" element={<DeccanwoodAuthGate />}>
                      <Route index element={<DeccanwoodWebView />} />
                      <Route path="packages" element={<PackagesPage />} />
                      <Route path="calendar" element={<ForestCalendarPage />} />
                      <Route path="package/:destinationId" element={<ForestPackageDetailPage />} />
                      <Route path="contact" element={<ForestContactPage />} />
                      <Route path="payment" element={<ForestPaymentPage />} />
                      <Route path="success" element={<ForestSuccessPage />} />
                      <Route path="pickup" element={<ForestRideLocationPage service="pickup" />} />
                      <Route path="drop" element={<ForestRideLocationPage service="drop" />} />
                    </Route>
                    <Route path="/nature-camps" element={<NatureCampAuthGate />}>
                      <Route path="ticket/:bookingId" element={<NatureCampTicketPage />} />
                      <Route path=":parkId" element={<NatureCampCalendarPage />} />
                      <Route path=":parkId/book" element={<NatureCampBookPage />} />
                      <Route path=":parkId/pickup" element={<NatureCampRideLocationPage service="pickup" />} />
                      <Route path=":parkId/drop" element={<NatureCampRideLocationPage service="drop" />} />
                      <Route path=":parkId/payment" element={<NatureCampPaymentPage />} />
                      <Route path=":parkId/success" element={<NatureCampSuccessPage />} />
                    </Route>
                    <Route path="/success" element={<SuccessPage />} />
                    <Route path="/gotohome" element={<GoToHomePage />} />
                    <Route path="/" element={<HomeRoute />} />
                    <Route path="*" element={<Navigate to={demoJourneyPath()} replace />} />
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
