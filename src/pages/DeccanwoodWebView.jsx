import { useMemo, useState } from 'react'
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
import { showAlertAtom } from '../store/alert'
import './DeccanwoodWebView.css'

/**
 * Landing page shell. Data comes from three mock “API” sources merged by parkId.
 * Later: swap parkDataSource getters to real APIs; keep mergeParkData + UI as-is.
 */
export function DeccanwoodWebView() {
  const navigate = useNavigate()
  const showAlert = useSetAtom(showAlertAtom)
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('all')

  const parks = useMemo(
    () => mergeParkData(getParkListing(), getParkRatings(), getParkDistances()),
    [],
  )

  const visibleParks = useMemo(
    () => filterParks(parks, { query, category }),
    [parks, query, category],
  )

  function goBack() {
    leaveDeccanwood(navigate)
  }

  function openParkDetails(park) {
    if (!park?.parkId) return
    if (!isDeccanwoodAuthenticated()) {
      showAlert({ msg: AUTH_REQUIRED_MESSAGE, error: true })
      return
    }
    // Deccan Woods & Trails → packages listing
    navigate(`/deccanwood-view/packages?parkId=${encodeURIComponent(park.parkId)}`)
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

        <ParkListing parks={visibleParks} onDetails={openParkDetails} />
      </div>
    </section>
  )
}
