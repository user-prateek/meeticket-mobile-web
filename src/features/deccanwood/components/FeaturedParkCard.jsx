import { formatParkPrice } from '../utils/filterParks'

export function FeaturedParkCard({ park, onDetails }) {
  if (!park) return null

  return (
    <article className="dw-featured">
      {park.image ? (
        <img
          className="dw-featured__image"
          src={park.image}
          alt={park.parkName}
          draggable={false}
        />
      ) : (
        <div className="dw-featured__image" aria-hidden="true" />
      )}

      <div className="dw-featured__top">
        <span className="dw-featured__badge">{park.category || park.parkName}</span>
      </div>

      <div className="dw-featured__overlay">
        <h2 className="dw-featured__title">{park.parkName}</h2>
        <p className="dw-featured__desc">{park.description}</p>

        <div className="dw-featured__divider" />

        <div className="dw-featured__footer">
          {park.price != null ? (
            <div className="dw-price">
              <span className="dw-price__label">From</span>
              <span className="dw-price__value">{formatParkPrice(park.price)}</span>
            </div>
          ) : (
            <span />
          )}
          <button
            type="button"
            className="dw-details dw-details--solid"
            onClick={() => onDetails?.(park)}
          >
            Details
          </button>
        </div>
      </div>
    </article>
  )
}
