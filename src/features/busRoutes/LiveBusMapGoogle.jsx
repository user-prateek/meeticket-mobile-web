import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { GOOGLE_MAPS_MAP_ID, loadGoogleMaps } from '../../lib/googleMaps'
import { BusRouteMarker } from './BusRouteMarker'
import { orientOnRoute } from './routeGeometry'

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

function sameStop(a, b) {
  return Math.abs(Number(a.lat) - Number(b.lat)) < 1e-5 && Math.abs(Number(a.lng) - Number(b.lng)) < 1e-5
}

function metersBetween(a, b) {
  const dLat = (Number(a.lat) - Number(b.lat)) * 111320
  const dLng =
    (Number(a.lng) - Number(b.lng)) *
    111320 *
    Math.max(Math.cos((Number(a.lat) * Math.PI) / 180), 0.2)
  return Math.hypot(dLat, dLng)
}

function unitHash(value) {
  const raw = String(value || '')
  let hash = 2166136261
  for (let i = 0; i < raw.length; i += 1) {
    hash ^= raw.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0) / 4294967296
}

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

const VIEWPORT_BUS_COUNT = 5
const MOVE_MS = 1200

function nearestBuses(buses, center, count = VIEWPORT_BUS_COUNT) {
  const usable = buses.filter((bus) => Number.isFinite(bus.lat) && Number.isFinite(bus.lng))
  if (!usable.length) return []
  const origin = center || usable[0]
  return usable
    .map((bus, index) => {
      const pin = pinPosition(bus, index, usable)
      return { bus, pin, d: metersBetween(pin, origin) }
    })
    .sort((a, b) => a.d - b.d)
    .slice(0, Math.min(count, usable.length))
}

function easeInOut(t) {
  return t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2
}

function AdvancedMarkerCtor(gmaps) {
  return gmaps.marker?.AdvancedMarkerElement || window.google?.maps?.marker?.AdvancedMarkerElement || null
}

class OverlayHtml {
  constructor(gmaps, { map, position, content, zIndex, onClick }) {
    this.position = position
    this.content = content
    this.zIndex = zIndex ?? 0
    this.onClick = onClick
    this.div = null
    const overlay = new gmaps.OverlayView()
    overlay.onAdd = () => {
      this.div = this.content
      this.div.style.position = 'absolute'
      this.div.style.zIndex = String(this.zIndex)
      if (this.onClick) {
        this.div.style.cursor = 'pointer'
        this.div.addEventListener('click', this.onClick)
      }
      overlay.getPanes().overlayMouseTarget.appendChild(this.div)
    }
    overlay.draw = () => {
      const projection = overlay.getProjection()
      if (!projection || !this.div) return
      const point = projection.fromLatLngToDivPixel(
        new gmaps.LatLng(this.position.lat, this.position.lng),
      )
      if (!point) return
      this.div.style.left = `${point.x}px`
      this.div.style.top = `${point.y}px`
      this.div.style.transform = 'translate(-50%, -100%)'
    }
    overlay.onRemove = () => {
      if (this.onClick && this.div) this.div.removeEventListener('click', this.onClick)
      this.div?.parentNode?.removeChild(this.div)
      this.div = null
    }
    overlay.setMap(map)
    this.overlay = overlay
  }

  setPosition(position) {
    this.position = position
    this.overlay.draw()
  }

  setMap(map) {
    this.overlay.setMap(map)
  }
}

function mountHtml({ gmaps, map, position, zIndex, node, onClick }) {
  const host = document.createElement('div')
  host.className = 'br-gmap-marker-host'
  const root = createRoot(host)
  root.render(node)

  const AdvancedMarkerElement = AdvancedMarkerCtor(gmaps)
  let marker
  try {
    if (!AdvancedMarkerElement) throw new Error('no advanced marker')
    marker = new AdvancedMarkerElement({
      map,
      position,
      content: host,
      zIndex,
      gmpClickable: Boolean(onClick),
    })
    if (onClick) marker.addListener('gmp-click', onClick)
  } catch {
    marker = new OverlayHtml(gmaps, { map, position, content: host, zIndex, onClick })
  }

  return {
    setPosition(next) {
      if (marker instanceof OverlayHtml) marker.setPosition(next)
      else marker.position = next
    },
    update(nextNode) {
      root.render(nextNode)
    },
    clear() {
      if (marker instanceof OverlayHtml) marker.setMap(null)
      else marker.map = null
      root.unmount()
    },
  }
}

/** True if `point` is inside bounds with ~8% inset (same idea as Leaflet pad(-0.08)). */
function boundsContainsPadded(bounds, point, inset = 0.08) {
  if (!bounds || !point) return false
  const ne = bounds.getNorthEast()
  const sw = bounds.getSouthWest()
  const latSpan = ne.lat() - sw.lat()
  const lngSpan = ne.lng() - sw.lng()
  if (!(latSpan > 0) || !(lngSpan > 0)) return bounds.contains(point)
  const padLat = latSpan * inset
  const padLng = lngSpan * inset
  const lat = Number(point.lat)
  const lng = Number(point.lng)
  return (
    lat >= sw.lat() + padLat &&
    lat <= ne.lat() - padLat &&
    lng >= sw.lng() + padLng &&
    lng <= ne.lng() - padLng
  )
}

/**
 * Keep You centered; step zoom out until ~5 nearest buses fit.
 * (Do not use fitBounds — it recenters and often over-zooms on Google.)
 */
function fitLiveBusView(map, gmaps, buses, center, destination, { onDone } = {}) {
  if (!map || !gmaps) {
    onDone?.()
    return () => {}
  }

  const focus =
    center && Number.isFinite(Number(center.lat)) && Number.isFinite(Number(center.lng))
      ? { lat: Number(center.lat), lng: Number(center.lng) }
      : null

  if (!focus) {
    const first = buses.find((bus) => Number.isFinite(bus.lat) && Number.isFinite(bus.lng))
    if (first) map.setCenter({ lat: first.lat, lng: first.lng })
    else if (destination) map.setCenter(destination)
    map.setZoom(15)
    onDone?.()
    return () => {}
  }

  const targets = nearestBuses(buses, focus, VIEWPORT_BUS_COUNT)
  if (!targets.length) {
    map.setCenter(focus)
    map.setZoom(16)
    onDone?.()
    return () => {}
  }

  const maxZoom = 17
  const minZoom = 13
  let cancelled = false
  let listener = null

  function clearListener() {
    if (listener) {
      gmaps.event.removeListener(listener)
      listener = null
    }
  }

  function step() {
    if (cancelled) return
    clearListener()
    gmaps.event.trigger(map, 'resize')
    map.setCenter(focus)
    const zoom = map.getZoom()
    const bounds = map.getBounds()
    const allVisible =
      bounds && targets.every(({ pin }) => boundsContainsPadded(bounds, pin, 0.08))
    if (allVisible || !Number.isFinite(zoom) || zoom <= minZoom) {
      map.setCenter(focus)
      onDone?.()
      return
    }
    map.setZoom(zoom - 1)
    map.setCenter(focus)
    listener = gmaps.event.addListenerOnce(map, 'idle', step)
  }

  gmaps.event.trigger(map, 'resize')
  map.setCenter(focus)
  map.setZoom(maxZoom)
  listener = gmaps.event.addListenerOnce(map, 'idle', step)

  return () => {
    cancelled = true
    clearListener()
  }
}

/**
 * /livebus list map on Google Maps JS (`VITE_LIVEBUS_MAP_PROVIDER=google`).
 */
export function GoogleLiveBusMap({ center, destination, buses, onSelect }) {
  const hostRef = useRef(null)
  const mapRef = useRef(null)
  const gmapsRef = useRef(null)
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
    if (dist < 1 || dist > 450) {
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
    loadGoogleMaps()
      .then((gmaps) => {
        if (cancelled || !hostRef.current || mapRef.current) return
        gmapsRef.current = gmaps
        const start = centerRef.current || { lat: 17.44, lng: 78.48 }
        mapRef.current = new gmaps.Map(hostRef.current, {
          center: start,
          zoom: 18,
          mapId: GOOGLE_MAPS_MAP_ID,
          disableDefaultUI: true,
          zoomControl: false,
          gestureHandling: 'greedy',
          clickableIcons: false,
        })
        setReady(true)
      })
      .catch((error) => {
        if (import.meta.env.DEV) console.warn('[livebus] Google map failed', error)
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
      mapRef.current = null
    }
  }, [])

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
    const gmaps = gmapsRef.current
    if (!ready || !map || !gmaps) return undefined

    const placesKey = [
      you ? `${you.lat},${you.lng}` : '',
      destination ? `${destination.lat},${destination.lng},${destination.name || ''}` : '',
    ].join('|')
    if (placesKey !== placesKeyRef.current) {
      if (you) {
        if (!youMarkerRef.current) {
          youMarkerRef.current = mountHtml({
            gmaps,
            map,
            position: you,
            zIndex: 4,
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
          destMarkerRef.current = mountHtml({
            gmaps,
            map,
            position: destination,
            zIndex: 3,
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
      const handle = mountHtml({
        gmaps,
        map,
        position: pos,
        zIndex: 5,
        onClick: selectBus,
        node,
      })
      handle.lastPos = pos
      markersByIdRef.current.set(bus.id, handle)
    })

    const shouldFit =
      (buses.length || you || destination) &&
      (!fittedRef.current || (buses.length > 0 && !fittedWithBusesRef.current))
    if (!shouldFit) return undefined

    const busCount = buses.length
    let cancelFit = () => {}
    const t1 = window.setTimeout(() => {
      cancelFit()
      cancelFit = fitLiveBusView(map, gmaps, buses, you, destination) || (() => {})
    }, 50)
    const t2 = window.setTimeout(() => {
      cancelFit()
      cancelFit =
        fitLiveBusView(map, gmaps, buses, you, destination, {
          onDone: () => {
            fittedRef.current = true
            if (busCount > 0) fittedWithBusesRef.current = true
          },
        }) || (() => {})
    }, 220)
    return () => {
      window.clearTimeout(t1)
      window.clearTimeout(t2)
      cancelFit()
    }
  }, [ready, buses, you, destination])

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
        map.setCenter(next)
        map.setZoom(17)
      },
      () => {
        if (you) {
          map.setCenter(you)
          map.setZoom(17)
        }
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
