import { useEffect, useRef, useState } from 'react'
import { fetchGoogleDrivingRouteVia } from '../../lib/googleMaps'
import { mountLeafletHtmlMarker } from '../../lib/leafletHtmlMarker'
import { isLiveBusRouteRouterGoogle } from '../../lib/mapProvider'
import {
  fetchOsmDrivingRouteVia,
  loadLeaflet,
  OSM_ATTRIBUTION,
  OSM_TILE_URL,
} from '../../lib/osmMaps'
import { BusRouteMarker } from './BusRouteMarker'
import { haversineM, orientOnRoute } from './routeGeometry'

async function fetchRoutePath(waypoints) {
  if (isLiveBusRouteRouterGoogle()) {
    return fetchGoogleDrivingRouteVia(waypoints)
  }
  return fetchOsmDrivingRouteVia(waypoints)
}

/** Route start — plain blue circle (no vehicle glyph). */
function StartPin() {
  return <span className="rd-pin rd-pin--start" aria-hidden="true" />
}

/** Route end — red stop marker (reference). */
function EndPin() {
  return (
    <span className="rd-pin rd-pin--end" aria-hidden="true">
      <span className="rd-pin__stop" />
    </span>
  )
}

function busNode({ label, category, heading, showDirection }) {
  return (
    <BusRouteMarker
      label={label}
      category={category}
      heading={heading}
      showDirection={Boolean(showDirection) && Number.isFinite(Number(heading))}
    />
  )
}

function asLatLngs(points) {
  return (points || [])
    .map((point) => ({ lat: Number(point?.lat), lng: Number(point?.lng) }))
    .filter((point) => Number.isFinite(point.lat) && Number.isFinite(point.lng))
}

function routeKey(points, routeStart, routeEnd, fitKey = '') {
  const stops = asLatLngs(points)
    .map((point) => `${point.lat.toFixed(5)},${point.lng.toFixed(5)}`)
    .join('|')
  const start = routeStart ? `${routeStart.lat},${routeStart.lng}` : ''
  const end = routeEnd ? `${routeEnd.lat},${routeEnd.lng}` : ''
  // fitKey (e.g. vehicle id) forces rebuild + zoom reset when the bus changes
  // even if stop geometry is the same corridor.
  return `${fitKey}::${stops}::${start}::${end}`
}

function easeInOut(t) {
  return t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2
}

const MOVE_MS = 900

/**
 * Map plot (reference):
 * 1. first stop (min stop_sequence) highlighted
 * 2. intermediate stops as regular dots
 * 3. Road path through stops (`VITE_LIVEBUS_ROUTE_PROVIDER`: osrm | google)
 * 4. last stop (max stop_sequence) highlighted
 * 5. bus at last is_crossed stop (animated on poll)
 */
export function RouteLineMap({
  points = [],
  stops = [],
  routeStart,
  routeEnd,
  bus,
  busLabel,
  busCategory = '',
  fitKey = '',
}) {
  const hostRef = useRef(null)
  const mapRef = useRef(null)
  const leafletRef = useRef(null)
  const pathRef = useRef([])
  const lineLayerRef = useRef(null)
  const staticMarkersRef = useRef([])
  const circleLayersRef = useRef([])
  const busMarkerRef = useRef(null)
  const busPosRef = useRef(null)
  const animRef = useRef(0)
  const fittedRef = useRef(false)
  const busFocusedRef = useRef(false)
  const builtKeyRef = useRef('')
  const busRef = useRef(bus)
  const [ready, setReady] = useState(false)
  busRef.current = bus

  function cancelAnim() {
    if (animRef.current) window.cancelAnimationFrame(animRef.current)
    animRef.current = 0
  }

  /**
   * Triangle rules:
   * - recent_positions (≥3) decide sense: toward A vs toward B
   * - road path tangent decides rotation (follows curves, not a straight shot to dest)
   * - no crumbs → no triangle
   */
  function markerDirection(atPoint) {
    const travel = Number(busRef.current?.heading)
    const show = Boolean(busRef.current?.showDirection) && Number.isFinite(travel)
    if (!show || !atPoint) return { heading: null, showDirection: false }

    const oriented = orientOnRoute(atPoint, pathRef.current, {
      lookAheadM: 28,
      preferredHeading: travel,
    })
    return {
      heading: Number.isFinite(oriented?.heading) ? oriented.heading : travel,
      showDirection: true,
    }
  }

  /** Prefer live bus + nearby route context so the vehicle is on-screen at load. */
  function fitAroundBus(busPos) {
    const map = mapRef.current
    const L = leafletRef.current
    if (!map || !L || !busPos) return
    const pads = {
      paddingTopLeft: [28, 72],
      paddingBottomRight: [28, 110],
      maxZoom: 16,
      animate: false,
    }
    const spots = [L.latLng(busPos.lat, busPos.lng)]
    for (const point of pathRef.current) {
      if (haversineM(busPos, point) <= 900) spots.push(L.latLng(point.lat, point.lng))
    }
    if (routeStart && Number.isFinite(Number(routeStart.lat)) && haversineM(busPos, routeStart) <= 900) {
      spots.push(L.latLng(Number(routeStart.lat), Number(routeStart.lng)))
    }
    if (routeEnd && Number.isFinite(Number(routeEnd.lat)) && haversineM(busPos, routeEnd) <= 900) {
      spots.push(L.latLng(Number(routeEnd.lat), Number(routeEnd.lng)))
    }
    map.invalidateSize()
    if (spots.length === 1) {
      map.setView(spots[0], 15, { animate: false })
      return
    }
    map.fitBounds(L.latLngBounds(spots), pads)
  }

  function resolveBusPoint(source = busRef.current) {
    if (!source || !Number.isFinite(Number(source.lat)) || !Number.isFinite(Number(source.lng))) {
      return null
    }
    const raw = { lat: Number(source.lat), lng: Number(source.lng) }
    const oriented = orientOnRoute(raw, pathRef.current, { lookAheadM: 28 })
    return source.source === 'live' ? raw : oriented?.point || raw
  }

  function animateBus(handle, from, to, label, category) {
    cancelAnim()
    const dist = haversineM(from, to)
    if (dist < 1) {
      const dir = markerDirection(to)
      handle.update(
        busNode({
          label,
          category,
          heading: dir.heading,
          showDirection: dir.showDirection,
        }),
      )
      handle.setPosition(to)
      busPosRef.current = to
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
      // Re-align to road tangent each frame; travel sense from recent_positions.
      const dir = markerDirection(next)
      handle.update(
        busNode({
          label,
          category,
          heading: dir.heading,
          showDirection: dir.showDirection,
        }),
      )
      handle.setPosition(next)
      if (t < 1) {
        animRef.current = window.requestAnimationFrame(tick)
      } else {
        animRef.current = 0
        busPosRef.current = to
      }
    }
    animRef.current = window.requestAnimationFrame(tick)
  }

  // Build / rebuild map only when the stop geometry changes (not on every bus poll).
  useEffect(() => {
    const host = hostRef.current
    if (!host) return undefined

    let cancelled = false
    const key = routeKey(points, routeStart, routeEnd, fitKey)

    async function build() {
      const L = await loadLeaflet()
      if (cancelled || !hostRef.current) return

      if (!mapRef.current) {
        const waypoints = asLatLngs(points)
        const start = waypoints[0] || routeStart || routeEnd || { lat: 17.4, lng: 78.48 }
        leafletRef.current = L
        mapRef.current = L.map(hostRef.current, {
          center: [start.lat, start.lng],
          zoom: 12,
          zoomControl: false,
          attributionControl: true,
        })
        L.tileLayer(OSM_TILE_URL, { attribution: OSM_ATTRIBUTION, maxZoom: 19 }).addTo(mapRef.current)
      }

      if (builtKeyRef.current === key && pathRef.current.length && fittedRef.current) {
        setReady(true)
        return
      }

      const map = mapRef.current
      cancelAnim()
      busMarkerRef.current?.clear()
      busMarkerRef.current = null
      busPosRef.current = null
      staticMarkersRef.current.forEach((marker) => marker.clear())
      staticMarkersRef.current = []
      circleLayersRef.current.forEach((layer) => {
        try {
          map.removeLayer(layer)
        } catch {
          /* gone */
        }
      })
      circleLayersRef.current = []
      if (lineLayerRef.current) {
        try {
          map.removeLayer(lineLayerRef.current)
        } catch {
          /* gone */
        }
        lineLayerRef.current = null
      }

      const waypoints = asLatLngs(points)
      let pathPoints = waypoints
      if (waypoints.length > 1) {
        try {
          const route = await fetchRoutePath(waypoints)
          if (!cancelled && route?.path?.length) pathPoints = route.path
        } catch (error) {
          if (import.meta.env.DEV) {
            console.warn('[livebus] road route unavailable', error)
          }
        }
      }
      if (cancelled || !mapRef.current) return

      pathRef.current = pathPoints
      const line = pathPoints.map((point) => [point.lat, point.lng])
      lineLayerRef.current =
        line.length > 1
          ? L.polyline(line, { color: '#2f6bff', weight: 5, smoothFactor: 0 }).addTo(map)
          : null

      const startId = routeStart?.id
      const endId = routeEnd?.id
      asLatLngs(stops)
        .map((stop, index) => ({ ...stop, id: stops[index]?.id, name: stops[index]?.name }))
        .filter((stop) => stop.id !== startId && stop.id !== endId)
        .forEach((stop) => {
          const circle = L.circleMarker([stop.lat, stop.lng], {
            radius: 5,
            color: '#2f6bff',
            weight: 2,
            fillColor: '#ffffff',
            fillOpacity: 1,
          }).addTo(map)
          if (stop.name) circle.bindTooltip(stop.name, { direction: 'top', opacity: 0.95 })
          circleLayersRef.current.push(circle)
        })

      if (routeStart && Number.isFinite(Number(routeStart.lat)) && Number.isFinite(Number(routeStart.lng))) {
        staticMarkersRef.current.push(
          mountLeafletHtmlMarker({
            L,
            map,
            position: routeStart,
            zIndex: 2,
            className: 'rd-pin-host',
            node: <StartPin />,
          }),
        )
      }
      if (routeEnd && Number.isFinite(Number(routeEnd.lat)) && Number.isFinite(Number(routeEnd.lng))) {
        staticMarkersRef.current.push(
          mountLeafletHtmlMarker({
            L,
            map,
            position: routeEnd,
            zIndex: 2,
            className: 'rd-pin-host',
            node: <EndPin />,
          }),
        )
      }

      builtKeyRef.current = key
      fittedRef.current = false
      busFocusedRef.current = false
      setReady(true)

      const fitPads = { paddingTopLeft: [28, 64], paddingBottomRight: [28, 36] }
      const fitMap = () => {
        if (!mapRef.current || !leafletRef.current) return
        const L = leafletRef.current
        const busPos = resolveBusPoint()
        if (busPos) {
          fitAroundBus(busPos)
          busFocusedRef.current = true
          return
        }
        const bounds = lineLayerRef.current?.getBounds?.()
        if (bounds?.isValid?.()) {
          mapRef.current.fitBounds(bounds, fitPads)
          return
        }
        const waypoints = asLatLngs(points)
        if (waypoints.length) {
          mapRef.current.fitBounds(
            L.latLngBounds(waypoints.map((point) => [point.lat, point.lng])),
            fitPads,
          )
        }
      }
      fitMap()
      requestAnimationFrame(() => {
        if (cancelled || !mapRef.current) return
        mapRef.current.invalidateSize()
        fitMap()
        fittedRef.current = true
      })
      // Late layout (sheet/header) can leave the first fit short — refit once more.
      window.setTimeout(() => {
        if (cancelled || !mapRef.current) return
        mapRef.current.invalidateSize()
        fitMap()
      }, 120)
    }

    build().catch(() => {})

    return () => {
      cancelled = true
    }
  }, [points, stops, routeStart, routeEnd, fitKey])

  // Animate bus marker on poll updates without remounting the route.
  useEffect(() => {
    const map = mapRef.current
    const L = leafletRef.current
    if (!ready || !map || !L) return undefined

    if (!bus || !Number.isFinite(Number(bus.lat)) || !Number.isFinite(Number(bus.lng))) {
      cancelAnim()
      busMarkerRef.current?.clear()
      busMarkerRef.current = null
      busPosRef.current = null
      return undefined
    }

    const raw = { lat: Number(bus.lat), lng: Number(bus.lng) }
    // Snap estimate pins to the route; live GPS stays raw.
    const travel = Number(bus.heading)
    const oriented = orientOnRoute(raw, pathRef.current, {
      lookAheadM: 28,
      preferredHeading: Number.isFinite(travel) ? travel : null,
    })
    const live = bus.source === 'live'
    const busPos = live ? raw : oriented?.point || raw
    const dir = markerDirection(busPos)
    const category = busCategory || bus.category || ''

    if (!busMarkerRef.current) {
      busMarkerRef.current = mountLeafletHtmlMarker({
        L,
        map,
        position: busPos,
        zIndex: 3,
        className: 'rd-pin-host brm-host',
        node: busNode({
          label: busLabel,
          category,
          heading: dir.heading,
          showDirection: dir.showDirection,
        }),
      })
      busPosRef.current = busPos
      // Bus often arrives after the route-only fit — zoom once so it is in viewport.
      if (!busFocusedRef.current) {
        busFocusedRef.current = true
        const run = () => fitAroundBus(busPos)
        run()
        const t1 = window.setTimeout(run, 50)
        const t2 = window.setTimeout(run, 160)
        return () => {
          window.clearTimeout(t1)
          window.clearTimeout(t2)
        }
      }
      return undefined
    }

    animateBus(busMarkerRef.current, busPosRef.current || busPos, busPos, busLabel, category)
    return undefined
  }, [ready, bus, busLabel, busCategory])

  useEffect(() => {
    return () => {
      cancelAnim()
      busMarkerRef.current?.clear()
      busMarkerRef.current = null
      staticMarkersRef.current.forEach((marker) => marker.clear())
      staticMarkersRef.current = []
      circleLayersRef.current.forEach((layer) => {
        try {
          mapRef.current?.removeLayer(layer)
        } catch {
          /* gone */
        }
      })
      circleLayersRef.current = []
      if (lineLayerRef.current) {
        try {
          mapRef.current?.removeLayer(lineLayerRef.current)
        } catch {
          /* gone */
        }
      }
      mapRef.current?.remove()
      mapRef.current = null
      leafletRef.current = null
      pathRef.current = []
      builtKeyRef.current = ''
    }
  }, [])

  return <div ref={hostRef} className="rd-map" />
}
