import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ForestAppBar } from '../features/deccanwood/components/ForestAppBar'
import { LocationPinIcon, SearchIcon } from '../features/deccanwood/components/icons'
import '../features/deccanwood/components/deccanwoodShared.css'
import {
  resolveDeccanwoodPlace,
  reverseGeocodeDeccanwoodPlace,
  searchDeccanwoodPlaces,
} from '../features/deccanwood/lib/places'
import { buildDeccanwoodRidePath, clearDeccanwoodRideReturn } from '../features/deccanwood/lib/rideRedirect'
import { hasUserTripCoords, loadDeccanwoodTrip } from '../features/deccanwood/lib/tripContext'
import {
  loadNatureCampTrip,
  natureCampSuccessPath,
  resolveNatureCampMobile,
  resolveNatureCampPlace,
} from '../features/natureCamps/lib/natureCampPlace'
import { rememberNatureCampRideReturn } from '../features/natureCamps/lib/natureCampRideReturn'
import { loadUserContext } from '../lib/userContext'
import './ForestRideLocationPage.css'

function resolveMobile(bookingId) {
  return resolveNatureCampMobile(bookingId) || String(loadUserContext()?.mobile || '').trim()
}

function initialUserPlace(isDrop) {
  const trip = loadNatureCampTrip() || loadDeccanwoodTrip()
  if (isDrop) {
    const lat = trip.toLat ?? trip.fromLat
    const lon = trip.toLon ?? trip.fromLon
    const name = trip.to || trip.from || ''
    if (lat == null || lon == null) return { lat: null, lon: null, name }
    return { lat, lon, name }
  }
  if (!hasUserTripCoords(trip)) {
    return { lat: null, lon: null, name: trip.from || '' }
  }
  return { lat: trip.fromLat, lon: trip.fromLon, name: trip.from || '' }
}

export function NatureCampRideLocationPage({ service = 'pickup' }) {
  const isDrop = service === 'drop'
  const navigate = useNavigate()
  const { parkId } = useParams()
  const [searchParams] = useSearchParams()
  const bookingId = searchParams.get('bookingId') || ''
  const successPath = natureCampSuccessPath(parkId, bookingId)
  const seed = useMemo(() => initialUserPlace(isDrop), [isDrop])

  const [park, setPark] = useState(null)
  const [parkError, setParkError] = useState('')
  const [query, setQuery] = useState(seed.name)
  const [selected, setSelected] = useState(null)
  const [suggestions, setSuggestions] = useState([])
  const [status, setStatus] = useState(seed.lat != null ? 'loading' : 'idle')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [booting, setBooting] = useState(seed.lat != null && seed.lon != null)
  const searchSeq = useRef(0)

  useEffect(() => {
    const controller = new AbortController()
    resolveNatureCampPlace(parkId, bookingId, { signal: controller.signal })
      .then((place) => {
        if (controller.signal.aborted) return
        if (!place) {
          setParkError('Park location is unavailable for this booking.')
          return
        }
        setPark(place)
        setParkError('')
      })
      .catch((err) => {
        if (controller.signal.aborted || err?.name === 'AbortError') return
        setParkError(err?.message || 'Could not load the park location.')
      })
    return () => controller.abort()
  }, [parkId, bookingId])

  useEffect(() => {
    if (seed.lat == null || seed.lon == null) return undefined
    const controller = new AbortController()
    setStatus('loading')
    reverseGeocodeDeccanwoodPlace(seed.lat, seed.lon, { signal: controller.signal })
      .then((place) => {
        if (controller.signal.aborted) return
        const next = place || {
          name: seed.name || (isDrop ? 'Drop location' : 'Pickup location'),
          address: seed.name || '',
          lat: seed.lat,
          lon: seed.lon,
          placeId: '',
        }
        setSelected(next)
        setQuery(next.name)
        setStatus('ready')
        setError('')
        setBooting(false)
      })
      .catch((err) => {
        if (controller.signal.aborted || err?.name === 'AbortError') return
        if (seed.name) {
          setSelected({
            name: seed.name,
            address: seed.name,
            lat: seed.lat,
            lon: seed.lon,
            placeId: '',
          })
          setQuery(seed.name)
          setStatus('ready')
          setError('')
          setBooting(false)
          return
        }
        setStatus('error')
        setError(err?.message || 'Could not read the current location.')
        setBooting(false)
      })
    return () => controller.abort()
  }, [isDrop, seed.lat, seed.lon, seed.name])

  useEffect(() => {
    const text = query.trim()
    if (booting) return undefined
    if (selected && text === selected.name) {
      setSuggestions([])
      return undefined
    }
    if (text.length < 2) {
      setSuggestions([])
      return undefined
    }

    const seq = ++searchSeq.current
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      setStatus('searching')
      searchDeccanwoodPlaces(text, { signal: controller.signal })
        .then((rows) => {
          if (controller.signal.aborted || seq !== searchSeq.current) return
          setSuggestions(rows)
          setStatus(rows.length ? 'ready' : 'empty')
          setError('')
        })
        .catch((err) => {
          if (controller.signal.aborted || err?.name === 'AbortError' || seq !== searchSeq.current) {
            return
          }
          setSuggestions([])
          setStatus('error')
          setError(err?.message || 'Could not load location suggestions.')
        })
    }, 280)

    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [booting, query, selected])

  function onQueryChange(value) {
    setQuery(value)
    setSelected(null)
    setError('')
  }

  function clearQuery() {
    setQuery('')
    setSelected(null)
    setSuggestions([])
    setStatus('idle')
    setError('')
  }

  async function chooseSuggestion(row) {
    setBusy(true)
    setError('')
    try {
      const place = await resolveDeccanwoodPlace(row.placeId)
      setSelected(place)
      setQuery(place.name)
      setSuggestions([])
      setStatus('ready')
    } catch (err) {
      setError(err?.message || 'Could not read the selected location.')
    } finally {
      setBusy(false)
    }
  }

  function continueToRide() {
    if (!selected || selected.lat == null || selected.lon == null) {
      setError('Select a location from the suggestions to continue.')
      return
    }
    if (!park) {
      setError(parkError || 'Park location is unavailable for this booking.')
      return
    }

    try {
      const ridePath = isDrop
        ? buildDeccanwoodRidePath({
            fromLat: park.lat,
            fromLon: park.lon,
            toLat: selected.lat,
            toLon: selected.lon,
            from: park.name,
            to: selected.name,
            mobile: resolveMobile(bookingId),
          })
        : buildDeccanwoodRidePath({
            fromLat: selected.lat,
            fromLon: selected.lon,
            toLat: park.lat,
            toLon: park.lon,
            from: selected.name,
            to: park.name,
            mobile: resolveMobile(bookingId),
          })
      clearDeccanwoodRideReturn()
      rememberNatureCampRideReturn(successPath)
      navigate(ridePath)
    } catch (err) {
      setError(err?.message || 'Could not open ride options.')
    }
  }

  const title = isDrop ? 'Drop Service' : 'Pickup Service'
  const fieldLabel = isDrop ? 'Drop location' : 'Pickup location'
  const otherLabel = isDrop ? 'Pickup from' : 'Drop at'
  const canContinue = Boolean(selected?.lat != null && selected?.lon != null && park && !busy)

  return (
    <section className="dw-ride-loc">
      <ForestAppBar title={title} onBack={() => navigate(successPath)} />

      <div className="dw-ride-loc__body">
        <p className="dw-ride-loc__lead">
          {isDrop
            ? 'Choose where you want to be dropped after the park.'
            : 'Choose where the ride should pick you up for the park.'}
        </p>

        <div className="dw-ride-loc__park">
          <LocationPinIcon size={18} />
          <div>
            <span>{otherLabel}</span>
            <strong>{park?.name || (parkError ? 'Unavailable' : 'Loading park…')}</strong>
          </div>
        </div>

        <label className="dw-ride-loc__field">
          <span>{fieldLabel}</span>
          <div className="dw-ride-loc__search">
            <SearchIcon size={18} />
            <input
              type="search"
              value={query}
              onChange={(event) => onQueryChange(event.target.value)}
              placeholder={isDrop ? 'Search drop location' : 'Search pickup location'}
              autoComplete="off"
              enterKeyHint="search"
            />
            {query ? (
              <button type="button" className="dw-ride-loc__clear" onClick={clearQuery}>
                Clear
              </button>
            ) : null}
          </div>
        </label>

        {selected ? (
          <p className="dw-ride-loc__selected">
            {selected.address || selected.name}
          </p>
        ) : null}

        {status === 'loading' || status === 'searching' ? (
          <p className="dw-ride-loc__status" role="status">
            {status === 'loading' ? 'Finding your location…' : 'Searching locations…'}
          </p>
        ) : null}

        {status === 'empty' ? (
          <p className="dw-ride-loc__status">No matching locations. Try a nearby landmark.</p>
        ) : null}

        {error || parkError ? (
          <p className="dw-ride-loc__error" role="alert">
            {error || parkError}
          </p>
        ) : null}

        {suggestions.length ? (
          <ul className="dw-ride-loc__list">
            {suggestions.map((row) => (
              <li key={row.placeId}>
                <button type="button" onClick={() => chooseSuggestion(row)} disabled={busy}>
                  <LocationPinIcon size={16} />
                  <span>
                    <strong>{row.name}</strong>
                    <em>{row.address}</em>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      <div className="dw-ride-loc__footer">
        <button type="button" disabled={!canContinue} onClick={continueToRide}>
          Continue
        </button>
      </div>
    </section>
  )
}
