import { formatParkPrice } from '../utils/filterParks'

export function ParkGridCard({ park, onDetails }) {
  if (!park) return null

  return (
    <article className="dw-grid-card">
      <div className="dw-grid-card__media">
        <img
          className="dw-grid-card__image"
          src={park.image}
          alt={park.parkName}
          draggable={false}
        />
        <span className="dw-grid-card__badge">{park.category}</span>
      </div>

      <div className="dw-grid-card__body">
        <h3 className="dw-grid-card__title">{park.parkName}</h3>
        <p className="dw-grid-card__desc">{park.description}</p>

        <div className="dw-grid-card__divider" />

        <div className="dw-grid-card__footer">
          <div className="dw-price dw-price--grid">
            <span className="dw-price__label">From</span>
            <span className="dw-price__value">{formatParkPrice(park.price)}</span>
          </div>
          <button
            type="button"
            className="dw-details dw-details--soft"
            onClick={() => onDetails?.(park)}
          >
            Details
          </button>
        </div>
      </div>
    </article>
  )
}
