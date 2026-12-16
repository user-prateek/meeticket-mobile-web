import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { mountLeafletHtmlMarker } from '../../lib/leafletHtmlMarker'
import { isLiveBusListMapGoogle } from '../../lib/mapProvider'
import { loadLeaflet, OSM_ATTRIBUTION, OSM_TILE_URL } from '../../lib/osmMaps'
import { BusRouteMarker } from './BusRouteMarker'
import {
  FIT_MAX_ZOOM,
  FIT_MIN_ZOOM,
  MAP_MAX_ZOOM,
  MAP_MIN_ZOOM,
  metersBetween,
  nearestBusesForViewport,
  VIEWPORT_BUS_COUNT,
} from './liveBusMapViewport'
import { orientOnRoute } from './routeGeometry'

const GoogleLiveBusMapLazy = lazy(() =>
  import('./LiveBusMapGoogle').then((mod) => ({ default: mod.GoogleLiveBusMap })),
)

/** Path for road-aligned heading: GPS crumbs, else bus → destination. */
function busOrientationPath(bus) {
  const crumbs = Array.isArray(bus?.recentPositions) ? bus.recentPositions : []
  if (crumbs.length >= 2) return crumbs
  if (
    Number.isFinite(Number(bus?.lat)) &&
    Number.isFinite(Number(bus?.lng)) &&
    Number.isFinite(Number(bus?.destLat)) &&
    Number.isFinite(Number(bus?.destLng))
  ) {
    return [
      { lat: Number(bus.lat), lng: Number(bus.lng) },
      { lat: Number(bus.destLat), lng: Number(bus.destLng) },
    ]
  }
  return []
}

/**
 * recent_positions (≥3) → show triangle + travel sense (A vs B).
 * Align to crumb path when possible; else bus→destination segment (not raw GPS bearing).
 */
function orientBusMarker(bus, position) {
  const travel = Number(bus?.heading)
  if (!bus?.showDirection || !Number.isFinite(travel)) {
    return { heading: null, showDirection: false }
  }
  const path = busOrientationPath(bus)
  if (path.length >= 2) {
    const oriented = orientOnRoute(position || bus, path, {
      lookAheadM: 28,
      preferredHeading: travel,
    })
    if (Number.isFinite(oriented?.heading)) {
      return { heading: oriented.heading, showDirection: true }
    }
  }
  return { heading: travel, showDirection: true }
}

/** Customer location — clear pin so nearby buses are easy to compare. */
function YouPin() {
  return (
    <div className="br-you" aria-label="Your location">
      <span className="br-you__label">You</span>
      <span className="br-you__pin" aria-hidden="true">
        <svg width="28" height="36" viewBox="0 0 28 36" fill="none">
          <path
            d="M14 0C6.82 0 1 5.82 1 13c0 9.75 13 23 13 23s13-13.25 13-23C27 5.82 21.18 0 14 0Z"
            fill="#FF5A1F"
          />
          <circle cx="14" cy="13" r="5" fill="#fff" />
        </svg>
      </span>
    </div>
  )
}

function DestPin({ name = 'Destination' }) {
  return (
    <div className="br-dest" aria-label={name}>
      <span className="br-dest__label">{name}</span>
      <span className="br-dest__dot" aria-hidden="true" />
    </div>
  )
}

function MapControls({ onLocate }) {
  return (
    <button type="button" className="br-locate" onClick={onLocate} aria-label="My location">
      <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
        <circle cx="10" cy="10" r="3" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <path
          d="M10 2.5v2.2M10 15.3v2.2M2.5 10h2.2M15.3 10h2.2"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    </button>
  )
}

function point(value) {
  if (!value || !Number.isFinite(Number(value.lat)) || !Number.isFinite(Number(value.lng))) return null
  return { lat: Number(value.lat), lng: Number(value.lng) }
}

function sameStop(a, b) {
  return Math.abs(Number(a.lat) - Number(b.lat)) < 1e-5 && Math.abs(Number(a.lng) - Number(b.lng)) < 1e-5
}

/** Stable hash → [0,1) so overlapping boarding pins keep a fixed micro-offset. */
function unitHash(value) {
  const raw = String(value || '')
  let hash = 2166136261
  for (let i = 0; i < raw.length; i += 1) {
    hash ^= raw.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0) / 4294967296
}

/**
 * Plot true coords when we have vehicle GPS.
 * nearby-buses often only has boarding_stop — then many buses share one lat/lng.
 * Use a tiny, id-stable nudge (not a 120 m hex ring) so stacks stay readable
 * without looking randomly planted off-road.
 */
function pinPosition(bus, index, buses) {
  const base = { lat: Number(bus.lat), lng: Number(bus.lng) }
  if (bus.positionSource === 'vehicle') return base
  const stacked = buses.filter((other) => sameStop(other, bus)).length
  if (stacked <= 1) return base
  const angle = unitHash(bus.id || bus.vehicleId || index) * Math.PI * 2
  const meters = 10 + unitHash(`${bus.id}:r`) * 14
  return {
    lat: base.lat + (meters / 111320) * Math.cos(angle),
    lng:
      base.lng +
      (meters / (111320 * Math.max(Math.cos((base.lat * Math.PI) / 180), 0.2))) * Math.sin(angle),
  }
}

/**
 * Center on trip `from`; zoom out only until ~4–5 nearby buses fit (capped).
 * Device GPS is irrelevant for viewport.
 */
function fitLiveBusView(map, L, buses, fromCenter, destination) {
  if (!map || !L) return

  const focus =
    fromCenter && Number.isFinite(Number(fromCenter.lat)) && Number.isFinite(Number(fromCenter.lng))
      ? { lat: Number(fromCenter.lat), lng: Number(fromCenter.lng) }
      : null

  if (!focus) {
    const first = buses.find((bus) => Number.isFinite(bus.lat) && Number.isFinite(bus.lng))
    if (first) map.setView([first.lat, first.lng], 15, { animate: false })
    else if (destination) map.setView([destination.lat, destination.lng], 14, { animate: false })
    return
  }

  const targets = nearestBusesForViewport(buses, focus, {
    count: VIEWPORT_BUS_COUNT,
    pinFor: (bus, index, list) => pinPosition(bus, index, list),
  })
  if (!targets.length) {
    map.setView([focus.lat, focus.lng], 15, { animate: false })
    return
  }

  map.setView([focus.lat, focus.lng], FIT_MAX_ZOOM, { animate: false })

  for (let zoom = FIT_MAX_ZOOM; zoom >= FIT_MIN_ZOOM; zoom -= 1) {
    map.setView([focus.lat, focus.lng], zoom, { animate: false })
    const bounds = map.getBounds()
    if (!bounds) break
    const pad = bounds.pad(-0.08)
    const allVisible = targets.every(({ pin }) => pad.contains([pin.lat, pin.lng]))
    if (allVisible) break
  }
}

const MOVE_MS = 1200

function easeInOut(t) {
  return t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2
}

function OsmLiveBusMap({ center, destination, buses, onSelect }) {
  const hostRef = useRef(null)
  const mapRef = useRef(null)
  const leafletRef = useRef(null)
  const markersByIdRef = useRef(new Map())
  const animByIdRef = useRef(new Map())
  const busesByIdRef = useRef(new Map())
  const youMarkerRef = useRef(null)
  const destMarkerRef = useRef(null)
  const fittedRef = useRef(false)
  const fittedWithBusesRef = useRef(false)
  const placesKeyRef = useRef('')
  const centerRef = useRef(center)
  const onSelectRef = useRef(onSelect)
  const [ready, setReady] = useState(false)
  const [liveYou, setLiveYou] = useState(null)
  centerRef.current = center
  onSelectRef.current = onSelect

  const you = liveYou || center

  function cancelAnim(id) {
    const frame = animByIdRef.current.get(id)
    if (frame) window.cancelAnimationFrame(frame)
    animByIdRef.current.delete(id)
  }

  function animateMarker(id, handle, from, to) {
    cancelAnim(id)
    const dist = metersBetween(from, to)
    if (dist < 1) {
      handle.setPosition(to)
      handle.lastPos = to
      return
    }
    // Large jumps are boarding↔live GPS swaps or stop reassignment — snap, don't teleport-glide.
    if (dist > 450) {
      handle.setPosition(to)
      handle.lastPos = to
      return
    }
    const started = performance.now()
    const tick = (now) => {
      const t = Math.min(1, (now - started) / MOVE_MS)
      const k = easeInOut(t)
      const next = {
        lat: from.lat + (to.lat - from.lat) * k,
        lng: from.lng + (to.lng - from.lng) * k,
      }
      handle.setPosition(next)
      if (t < 1) {
        animByIdRef.current.set(id, window.requestAnimationFrame(tick))
      } else {
        animByIdRef.current.delete(id)
        handle.lastPos = to
      }
    }
    animByIdRef.current.set(id, window.requestAnimationFrame(tick))
  }

  useEffect(() => {
    let cancelled = false
    loadLeaflet().then((L) => {
      if (cancelled || !hostRef.current || mapRef.current) return
      leafletRef.current = L
      const start = centerRef.current || { lat: 17.44, lng: 78.48 }
      const map = L.map(hostRef.current, {
        center: [start.lat, start.lng],
        zoom: 15,
        minZoom: MAP_MIN_ZOOM,
        maxZoom: MAP_MAX_ZOOM,
        // Soft clamp to India — pinch can't escape to other continents.
        maxBounds: [
          [6, 67],
          [36, 98],
        ],
        maxBoundsViscosity: 0.85,
        zoomControl: false,
        attributionControl: true,
      })
      L.tileLayer(OSM_TILE_URL, {
        attribution: OSM_ATTRIBUTION,
        maxZoom: MAP_MAX_ZOOM,
        minZoom: MAP_MIN_ZOOM,
      }).addTo(map)
      mapRef.current = map
      requestAnimationFrame(() => {
        map.invalidateSize()
        setReady(true)
      })
    })
    return () => {
      cancelled = true
      animByIdRef.current.forEach((frame) => window.cancelAnimationFrame(frame))
      animByIdRef.current.clear()
      markersByIdRef.current.forEach((marker) => marker.clear())
      markersByIdRef.current.clear()
      youMarkerRef.current?.clear()
      youMarkerRef.current = null
      destMarkerRef.current?.clear()
      destMarkerRef.current = null
      mapRef.current?.remove()
      mapRef.current = null
    }
  }, [])

  // Prefer device GPS for the customer pin when the browser allows it.
  useEffect(() => {
    if (!navigator.geolocation) return undefined
    const onOk = (position) => {
      setLiveYou({
        lat: position.coords.latitude,
        lng: position.coords.longitude,
      })
    }
    navigator.geolocation.getCurrentPosition(onOk, () => {}, {
      enableHighAccuracy: true,
      maximumAge: 30000,
      timeout: 12000,
    })
    const watchId = navigator.geolocation.watchPosition(onOk, () => {}, {
      enableHighAccuracy: true,
      maximumAge: 15000,
      timeout: 20000,
    })
    return () => navigator.geolocation.clearWatch(watchId)
  }, [])

  useEffect(() => {
    const map = mapRef.current
    const L = leafletRef.current
    if (!ready || !map || !L) return

    const placesKey = [
      you ? `${you.lat},${you.lng}` : '',
      destination ? `${destination.lat},${destination.lng},${destination.name || ''}` : '',
    ].join('|')
    if (placesKey !== placesKeyRef.current) {
      if (you) {
        if (!youMarkerRef.current) {
          youMarkerRef.current = mountLeafletHtmlMarker({
            L,
            map,
            position: you,
            zIndex: 4,
            className: 'br-you-host',
            node: <YouPin />,
          })
        } else {
          youMarkerRef.current.setPosition(you)
          youMarkerRef.current.update(<YouPin />)
        }
      } else if (youMarkerRef.current) {
        youMarkerRef.current.clear()
        youMarkerRef.current = null
      }

      if (destination) {
        const destNode = <DestPin name={destination.name || 'Destination'} />
        if (!destMarkerRef.current) {
          destMarkerRef.current = mountLeafletHtmlMarker({
            L,
            map,
            position: destination,
            zIndex: 3,
            className: 'br-dest-host',
            node: destNode,
          })
        } else {
          destMarkerRef.current.setPosition(destination)
          destMarkerRef.current.update(destNode)
        }
      } else if (destMarkerRef.current) {
        destMarkerRef.current.clear()
        destMarkerRef.current = null
      }

      placesKeyRef.current = placesKey
    }

    busesByIdRef.current = new Map(buses.map((bus) => [bus.id, bus]))
    const nextIds = new Set(buses.map((bus) => bus.id))
    markersByIdRef.current.forEach((handle, id) => {
      if (nextIds.has(id)) return
      cancelAnim(id)
      handle.clear()
      markersByIdRef.current.delete(id)
    })

    buses.forEach((bus, index) => {
      const pos = pinPosition(bus, index, buses)
      const existing = markersByIdRef.current.get(bus.id)
      const canOpen = Boolean(bus.routeId || bus.vehicleId)
      const orientation = orientBusMarker(bus, pos)
      const busId = bus.id
      const selectBus = canOpen
        ? () => {
            const latest = busesByIdRef.current.get(busId)
            if (latest) onSelectRef.current?.(latest)
          }
        : undefined
      const node = (
        <BusRouteMarker
          code={bus.code}
          category={bus.category}
          heading={orientation.heading}
          showDirection={orientation.showDirection}
          onSelect={selectBus}
        />
      )
      if (existing) {
        existing.update(node)
        animateMarker(bus.id, existing, existing.lastPos || pos, pos)
        return
      }
      const handle = mountLeafletHtmlMarker({
        L,
        map,
        position: pos,
        className: 'br-bus-host brm-host',
        interactive: canOpen,
        onClick: selectBus,
        node,
      })
      handle.lastPos = pos
      markersByIdRef.current.set(bus.id, handle)
    })

    // Fit once on trip `from` + buses — GPS pin updates must not re-zoom.
    const from = centerRef.current
    const shouldFit =
      (buses.length || from || destination) &&
      (!fittedRef.current || (buses.length > 0 && !fittedWithBusesRef.current))
    map.invalidateSize()
    if (!shouldFit) return undefined

    const busCount = buses.length
    const runFit = () => {
      map.invalidateSize()
      fitLiveBusView(map, L, buses, centerRef.current, destination)
    }
    runFit()
    const t1 = window.setTimeout(runFit, 50)
    const t2 = window.setTimeout(() => {
      runFit()
      fittedRef.current = true
      if (busCount > 0) fittedWithBusesRef.current = true
    }, 200)
    return () => {
      window.clearTimeout(t1)
      window.clearTimeout(t2)
    }
  }, [ready, buses, center, destination])

  function locate() {
    const map = mapRef.current
    if (!map || !navigator.geolocation) return
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const next = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        }
        setLiveYou(next)
        map.setView([next.lat, next.lng], Math.min(17, MAP_MAX_ZOOM))
      },
      () => {
        const from = centerRef.current
        if (from) map.setView([from.lat, from.lng], Math.min(15, MAP_MAX_ZOOM))
      },
      { enableHighAccuracy: true, timeout: 10000 },
    )
  }

  return (
    <div className="br-map">
      <div ref={hostRef} className="br-map__canvas" />
      <MapControls onLocate={locate} />
    </div>
  )
}

export function LiveBusMap({ center, destination, buses = [], onSelect }) {
  const focus = useMemo(() => point(center), [center?.lat, center?.lng])
  const destName = destination?.name || ''
  const dropoff = useMemo(() => {
    const alight = point(destination)
    return alight ? { ...alight, name: destName } : null
  }, [destination?.lat, destination?.lng, destName])

  if (isLiveBusListMapGoogle()) {
    return (
      <Suspense
        fallback={
          <div className="br-map">
            <div className="br-map__canvas" />
          </div>
        }
      >
        <GoogleLiveBusMapLazy
          center={focus}
          destination={dropoff}
          buses={buses}
          onSelect={onSelect}
        />
      </Suspense>
    )
  }

  return <OsmLiveBusMap center={focus} destination={dropoff} buses={buses} onSelect={onSelect} />
}
