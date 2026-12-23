import { FeaturedParkCard } from './FeaturedParkCard'
import { ParkGridCard } from './ParkGridCard'

/**
 * Renders featured + curated grid from already-merged park rows.
 * Featured park is never repeated in the grid.
 */
export function ParkListing({ parks, onDetails }) {
  const featured = parks.find((park) => park.isFeatured) || null
  const gridParks = parks.filter((park) => !park.isFeatured)

  return (
    <div className="dw-listing">
      {featured ? <FeaturedParkCard park={featured} onDetails={onDetails} /> : null}

      <section className="dw-curated" aria-labelledby="dw-curated-heading">
        <h3 id="dw-curated-heading" className="dw-curated__title">
          Curated Nature Escapes
        </h3>
        <p className="dw-curated__subtitle">Official Telangana Forest Department Verified</p>

        {gridParks.length > 0 ? (
          <div className="dw-curated__grid">
            {gridParks.map((park) => (
              <ParkGridCard key={park.parkId} park={park} onDetails={onDetails} />
            ))}
          </div>
        ) : (
          <p className="dw-listing__empty">No parks match your filters.</p>
        )}
      </section>
    </div>
  )
}
