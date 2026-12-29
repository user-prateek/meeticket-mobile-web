import { FeaturedParkCard } from './FeaturedParkCard'
import { ParkGridCard } from './ParkGridCard'

/**
 * Featured Deccanwood card stays on top.
 * Curated Nature Escapes below comes from the park listing API.
 */
export function ParkListing({
  featuredPark,
  parks = [],
  curatedLoading = false,
  curatedError = '',
  onDetails,
}) {
  const gridParks = parks.filter((park) => !park.isFeatured && !park.isDeccanwood)

  return (
    <div className="dw-listing">
      {featuredPark ? <FeaturedParkCard park={featuredPark} onDetails={onDetails} /> : null}

      <section className="dw-curated" aria-labelledby="dw-curated-heading">
        <h3 id="dw-curated-heading" className="dw-curated__title">
          Curated Nature Escapes
        </h3>
        <p className="dw-curated__subtitle">Official Telangana Forest Department Verified</p>

        {curatedLoading ? <p className="dw-listing__empty">Loading parks…</p> : null}
        {!curatedLoading && curatedError ? (
          <p className="dw-listing__empty">{curatedError}</p>
        ) : null}
        {!curatedLoading && !curatedError && gridParks.length > 0 ? (
          <div className="dw-curated__grid">
            {gridParks.map((park) => (
              <ParkGridCard key={park.parkId} park={park} onDetails={onDetails} />
            ))}
          </div>
        ) : null}
        {!curatedLoading && !curatedError && gridParks.length === 0 ? (
          <p className="dw-listing__empty">No parks match your search.</p>
        ) : null}
      </section>
    </div>
  )
}
