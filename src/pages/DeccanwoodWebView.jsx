import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useSetAtom } from 'jotai'
import { Header } from '../components/Header'
import { ParkListing } from '../features/deccanwood/components/ParkListing'
import { SearchIcon } from '../features/deccanwood/components/icons'
import {
  getParkDistances,
  getParkListing,
  getParkRatings,
} from '../features/deccanwood/data/parkDataSource'
import { PARK_FILTERS, filterParks } from '../features/deccanwood/utils/filterParks'
import { mergeParkData } from '../features/deccanwood/utils/mergeParkData'
import {
  AUTH_REQUIRED_MESSAGE,
  isDeccanwoodAuthenticated,
} from '../features/deccanwood/lib/deccanwoodAuth'
import { leaveDeccanwood } from '../features/deccanwood/lib/nativeBridge'
import { fetchNatureCamps } from '../features/natureCamps/api/parkApi'
import { mapNatureCamp } from '../features/natureCamps/lib/parkMap'
import { saveSelectedPark } from '../features/natureCamps/lib/parkBookingState'
import { getParkAuthToken } from '../features/natureCamps/lib/parkAuthSession'
import { showAlertAtom } from '../store/alert'
import './DeccanwoodWebView.css'

function loadFeaturedDeccanwood() {
  const merged = mergeParkData(getParkListing(), getParkRatings(), getParkDistances())
  const featured = merged.find((park) => park.isFeatured) || merged[0] || null
  if (!featured) return null
  return { ...featured, isFeatured: true, isDeccanwood: true }
}

export function DeccanwoodWebView() {
  const navigate = useNavigate()
  const showAlert = useSetAtom(showAlertAtom)
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('all')
  const [curatedParks, setCuratedParks] = useState([])
  const [curatedLoading, setCuratedLoading] = useState(true)
  const [curatedError, setCuratedError] = useState('')

  const featuredPark = useMemo(() => loadFeaturedDeccanwood(), [])

  useEffect(() => {
    const controller = new AbortController()
    setCuratedLoading(true)
    fetchNatureCamps({ signal: controller.signal })
      .then((rows) => {
        if (controller.signal.aborted) return
        const mapped = rows
          .map(mapNatureCamp)
          .filter((park) => park.parkId && park.isActive && !park.isDeccanwood)
        setCuratedParks(mapped)
        setCuratedError('')
      })
      .catch((err) => {
        if (controller.signal.aborted || err?.name === 'AbortError') return
        setCuratedParks([])
        setCuratedError(err?.message || 'Could not load nature camps.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setCuratedLoading(false)
      })
    return () => controller.abort()
  }, [])

  const visibleFeatured = useMemo(() => {
    if (!featuredPark) return null
    return filterParks([featuredPark], { query, category })[0] || null
  }, [featuredPark, query, category])

  const visibleCurated = useMemo(
    () => filterParks(curatedParks, { query, category }),
    [curatedParks, query, category],
  )

  function goBack() {
    leaveDeccanwood(navigate)
  }

  function openParkDetails(park) {
    if (!park?.parkId) return
    if (park.isDeccanwood) {
      if (!isDeccanwoodAuthenticated()) {
        showAlert({ msg: AUTH_REQUIRED_MESSAGE, error: true })
        return
      }
      navigate('/deccanwood-view/packages?parkId=1')
      return
    }
    if (!getParkAuthToken()) {
      showAlert({
        msg: 'Park authentication is required. Please reopen Forest Safari from the MeeTicket app.',
        error: true,
      })
      return
    }
    saveSelectedPark(park)
    navigate(`/nature-camps/${encodeURIComponent(park.parkId)}`)
  }

  return (
    <section className="dw-view">
      <Header title="Forest Safari & Nature Camps" onBack={goBack} />

      <div className="dw-view__body">
        <label className="dw-view__search">
          <span className="dw-view__search-icon">
            <SearchIcon />
          </span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search safaris, lake camps, night walks.."
            aria-label="Search safaris, lake camps, night walks"
          />
        </label>

        <div className="dw-view__filters" role="tablist" aria-label="Experience categories">
          {PARK_FILTERS.map((item) => {
            const selected = category === item.id
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={selected}
                className={`dw-view__filter${selected ? ' is-selected' : ''}`}
                onClick={() => setCategory(item.id)}
              >
                {item.label}
              </button>
            )
          })}
        </div>

        <ParkListing
          featuredPark={visibleFeatured}
          parks={visibleCurated}
          curatedLoading={curatedLoading}
          curatedError={curatedError}
          onDetails={openParkDetails}
        />
      </div>
    </section>
  )
}
