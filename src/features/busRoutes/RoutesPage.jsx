import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Header } from '../../components/Header'
import { ChevronIcon } from '../../components/icons'
import { useAppNavigate } from '../../hooks/useAppNavigate'
import { GOTO_HOME_PATH } from '../../lib/appContext'
import { livebusPollMs } from '../../api/config'
import { hasRequiredTripParams, parseTripQuery } from '../../lib/tripQuery'
import { fetchBusRouteOptions } from './api'
import { LiveBusMap } from './LiveBusMap'
import { BUS_ROUTE_FILTERS, cardForFilter } from './mapBusRoutes'
import './RoutesPage.css'

function ListIcon() {
  return (
    <svg width="18" height="10" viewBox="0 0 18 10" fill="none" aria-hidden="true">
      <path
        d="M4 2.00032V0.000322581H18V2.00032H4ZM4 6.00032V4.00032H18V6.00032H4ZM4 10.0003V8.00032H18V10.0003H4ZM1 2.00032C0.72 2.00032 0.483333 1.90366 0.29 1.71032C0.0966666 1.51699 0 1.28032 0 1.00032C0 0.713656 0.0966666 0.476989 0.29 0.290323C0.483333 0.103656 0.72 0.00698925 1 0.000322581C1.28 -0.00634409 1.51667 0.0903225 1.71 0.290323C1.90333 0.490323 2 0.726989 2 1.00032C2 1.28032 1.90333 1.51699 1.71 1.71032C1.51667 1.90366 1.28 2.00032 1 2.00032ZM1 6.00032C0.72 6.00032 0.483333 5.90366 0.29 5.71032C0.0966666 5.52366 0 5.28699 0 5.00032C0 4.71366 0.0966666 4.47699 0.29 4.29032C0.483333 4.10366 0.72 4.00699 1 4.00032C1.28 3.99366 1.51667 4.09032 1.71 4.29032C1.90333 4.49032 2 4.72699 2 5.00032C2 5.27366 1.90333 5.51032 1.71 5.71032C1.51667 5.91032 1.28 6.00699 1 6.00032ZM1 10.0003C0.72 10.0003 0.483333 9.90366 0.29 9.71032C0.0966666 9.52365 0 9.28699 0 9.00032C0 8.71366 0.0966666 8.47699 0.29 8.29032C0.483333 8.10366 0.72 8.00699 1 8.00032C1.28 7.99366 1.51667 8.09032 1.71 8.29032C1.90333 8.49032 2 8.72699 2 9.00032C2 9.27366 1.90333 9.51032 1.71 9.71032C1.51667 9.91032 1.28 10.007 1 10.0003Z"
        fill="currentColor"
      />
    </svg>
  )
}

function MapIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 17 17" fill="none" aria-hidden="true">
      <path
        d="M11.0002 16.5L5.50021 14.575L1.23771 16.225C0.932153 16.3472 0.647986 16.3136 0.385208 16.1242C0.122431 15.9347 -0.00590278 15.6781 0.000208333 15.3542V2.52083C0.000208333 2.32528 0.0582639 2.15111 0.174375 1.99833C0.290486 1.84556 0.446319 1.72944 0.641875 1.65L5.50021 0L11.0002 1.925L15.2627 0.275C15.5683 0.152778 15.8524 0.186389 16.1152 0.375833C16.378 0.565278 16.5063 0.821944 16.5002 1.14583V13.9792C16.5002 14.1747 16.4422 14.3489 16.326 14.5017C16.2099 14.6544 16.0541 14.7706 15.8585 14.85L11.0002 16.5ZM10.0835 14.2542V3.52917L6.41687 2.24583V12.9708L10.0835 14.2542Z"
        fill="currentColor"
      />
    </svg>
  )
}

function isEtaLabel(label) {
  return /\bMin\b/i.test(String(label || ''))
}

function RouteCard({ card, onView }) {
  const departAsideClass = isEtaLabel(card.departLabel) ? 'is-eta' : 'is-time'
  const boardName = card.fromStop || card.from
  const alightName = card.toStop || card.to
  const routeLine =
    card.origin && card.destination
      ? `${card.origin} → ${card.destination}`
      : card.corridor || ''
  return (
    <article className="br-card">
      <span className="br-badge">{card.code}</span>
      <div className="br-stops">
        <div className="br-stop">
          <span className="br-mark is-from" aria-hidden="true" />
          <span className="br-stop__name is-board">{boardName}</span>
          {card.departLabel ? (
            <span className={`br-stop__aside ${departAsideClass}`}>{card.departLabel}</span>
          ) : (
            <span className="br-stop__aside" aria-hidden="true" />
          )}
        </div>
        <div className="br-stop">
          <span className="br-mark is-to" aria-hidden="true" />
          <span className="br-stop__name is-alight">{alightName}</span>
          {card.fareInr != null ? (
            <span className="br-stop__aside is-fare">₹{card.fareInr}</span>
          ) : (
            <span className="br-stop__aside" aria-hidden="true" />
          )}
        </div>
      </div>
      {routeLine ? <p className="br-corridor">{routeLine}</p> : null}
      <div className="br-divider" role="presentation" />
      <div className="br-card__foot">
        <div className="br-pills">
          {card.category ? <span className="br-pill">{card.category}</span> : null}
          {card.scheduled ? <span className="br-pill is-scheduled">Scheduled</span> : null}
        </div>
        <button
          type="button"
          className="br-view"
          onClick={() => onView?.(card)}
          disabled={card.canOpenRoute === false}
        >
          View Route <ChevronIcon size={14} />
        </button>
      </div>
    </article>
  )
}

function parseBoolFlag(raw, defaultValue = false) {
  const value = String(raw ?? '')
    .trim()
    .toLowerCase()
  if (!value) return defaultValue
  if (value === '0' || value === 'false' || value === 'no') return false
  if (value === '1' || value === 'true' || value === 'yes') return true
  return defaultValue
}

function flagFromSearch(search, key, defaultValue = false) {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)
  if (!params.has(key)) return defaultValue
  return parseBoolFlag(params.get(key), defaultValue)
}

/** URL wins when present; else `VITE_LIVEBUS_FILTER_BY_DESTINATION`; else default. */
function filterByDestinationFlag(search) {
  const params = new URLSearchParams(
    String(search || '').startsWith('?') ? String(search).slice(1) : String(search || ''),
  )
  if (params.has('filter_by_destination')) {
    return parseBoolFlag(params.get('filter_by_destination'), true)
  }
  return parseBoolFlag(import.meta.env.VITE_LIVEBUS_FILTER_BY_DESTINATION, true)
}

/**
 * /livebus?from_lat&from_lon&to_lat&to_lon&from&to
 * Optional flags (request always sends lat/lon + destination_*):
 * - filter_by_destination (URL, else VITE_LIVEBUS_FILTER_BY_DESTINATION, else true)
 * - show_all (default false) — true = full fleet (debug)
 */
export function RoutesPage() {
  const location = useLocation()
  const navigate = useAppNavigate()
  const showAll = useMemo(
    () => flagFromSearch(location.search, 'show_all', false),
    [location.search],
  )
  const filterByDestination = useMemo(
    () => filterByDestinationFlag(location.search),
    [location.search],
  )
  const paramsOk = hasRequiredTripParams(location.search)
  const trip = useMemo(() => {
    if (!paramsOk) return null
    return {
      ...parseTripQuery(location.search),
      showAll,
      filterByDestination,
    }
  }, [paramsOk, showAll, filterByDestination, location.search])
  const [view, setView] = useState('list')
  const [filterId, setFilterId] = useState('all')
  const [routes, setRoutes] = useState([])
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    if (!trip) {
      setRoutes([])
      setError('from_lat, from_lon, to_lat and to_lon are required')
      setStatus('error')
      return undefined
    }

    let cancelled = false
    let controller = null
    let timer = null
    let hasLoaded = false

    async function load() {
      controller?.abort()
      controller = new AbortController()
      if (!hasLoaded) {
        setStatus('loading')
        setError('')
      }
      try {
        const next = await fetchBusRouteOptions(trip, {
          signal: controller.signal,
          showAll: trip.showAll,
          filterByDestination: trip.filterByDestination,
        })
        if (cancelled) return
        setRoutes(next)
        setStatus('ready')
        setError('')
        hasLoaded = true
      } catch (err) {
        if (err?.name === 'AbortError' || cancelled) return
        if (!hasLoaded) {
          setRoutes([])
          setError(err?.message || 'Could not load bus routes')
          setStatus('error')
        }
      }
    }

    function scheduleNext() {
      timer = window.setTimeout(async () => {
        if (!cancelled && document.visibilityState === 'visible') await load()
        if (!cancelled) scheduleNext()
      }, livebusPollMs)
    }

    load().then(() => {
      if (!cancelled) scheduleNext()
    })

    return () => {
      cancelled = true
      controller?.abort()
      window.clearTimeout(timer)
    }
  }, [trip, reloadKey])

  const visible = useMemo(
    () => routes.map((card) => cardForFilter(card, filterId)).filter(Boolean),
    [filterId, routes],
  )
  const buses = useMemo(
    () => routes.filter((bus) => bus.lat != null && bus.lng != null),
    [routes],
  )
  const destination = useMemo(() => {
    const bus = routes.find((item) => item.destLat != null && item.destLng != null)
    if (!bus) return null
    return { lat: bus.destLat, lng: bus.destLng, name: bus.to }
  }, [routes])
  const mapCenter = useMemo(() => {
    if (trip?.fromLat == null || trip?.fromLon == null) return null
    return { lat: trip.fromLat, lng: trip.fromLon }
  }, [trip])

  function goHome() {
    navigate(GOTO_HOME_PATH, { replace: true })
  }

  const openRoute = useCallback(
    (card) => {
      if (!card?.vehicleId || card.canOpenRoute === false) return
      // ETA requires drop_stop_id; when destination is omitted (show_all /
      // filter_by_destination=false), seed with boarding and let detail expand
      // alighting to the route end.
      const dropStopId = card.destinationStopId || card.originStopId
      if (!dropStopId) return
      const params = new URLSearchParams(
        location.search.startsWith('?') ? location.search.slice(1) : location.search,
      )
      params.set('route_id', card.routeId)
      if (card.originStopId) params.set('from_stop_id', card.originStopId)
      params.set('to_stop_id', dropStopId)
      if (!card.destinationStopId) params.set('any_dest', '1')
      else params.delete('any_dest')
      if (card.code) params.set('code', card.code)
      if (card.vehicleId) params.set('vehicle_id', card.vehicleId)
      if (card.tripId) params.set('trip_id', card.tripId)
      if (card.fareInr != null) params.set('fare', String(card.fareInr))
      if (card.category) params.set('category', card.category)
      navigate(`/livebus/route?${params}`)
    },
    [location.search, navigate],
  )

  const subtitle = trip?.showAll
    ? 'Debug · show_all fleet'
    : !trip?.filterByDestination && trip?.fromPlace
      ? `From ${trip.fromPlace}`
      : trip?.fromPlace && trip?.toPlace
        ? `${trip.fromPlace} → ${trip.toPlace}`
        : null

  return (
    <section className="br-page">
      <Header title="Journey Options" subtitle={subtitle} onBack={goHome} />
      <div className="br-tabs" role="tablist" aria-label="Results view">
        <button
          type="button"
          role="tab"
          aria-selected={view === 'list'}
          className={view === 'list' ? 'is-active' : ''}
          onClick={() => setView('list')}
        >
          <ListIcon /> List View
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={view === 'map'}
          className={view === 'map' ? 'is-active' : ''}
          onClick={() => setView('map')}
        >
          <MapIcon /> Map View
        </button>
      </div>
      {view === 'list' ? (
        <div className="br-filters" role="tablist" aria-label="Service class">
          {BUS_ROUTE_FILTERS.map((filter) => (
            <button
              key={filter.id}
              type="button"
              role="tab"
              aria-selected={filterId === filter.id}
              className={`br-filter${filterId === filter.id ? ' is-active' : ''}`}
              onClick={() => setFilterId(filter.id)}
            >
              {filter.label}
            </button>
          ))}
        </div>
      ) : null}
      {view === 'map' ? (
        <LiveBusMap
          center={mapCenter || (buses[0] ? { lat: buses[0].lat, lng: buses[0].lng } : { lat: 17.4, lng: 78.48 })}
          destination={destination}
          buses={buses}
          onSelect={openRoute}
        />
      ) : null}
      <div className={`br-list${view === 'map' ? ' is-hidden' : ''}`}>
        {status === 'loading' ? <p className="br-status">Loading routes…</p> : null}
        {status === 'error' ? (
          <div className="br-status">
            <p>{error}</p>
            <button type="button" className="br-retry" onClick={() => setReloadKey((key) => key + 1)}>
              Retry
            </button>
          </div>
        ) : null}
        {status === 'ready' && view === 'list' && visible.length === 0 ? (
          <p className="br-status">
            {routes.length === 0 ? 'No nearby buses for this trip.' : 'No buses in this class.'}
          </p>
        ) : null}
        {status === 'ready' && view === 'list'
          ? visible.map((card) => <RouteCard key={card.id} card={card} onView={openRoute} />)
          : null}
      </div>
    </section>
  )
}
