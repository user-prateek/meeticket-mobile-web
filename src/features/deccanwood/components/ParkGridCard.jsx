import { formatParkPrice } from '../utils/filterParks'

export function ParkGridCard({ park, onDetails }) {
  if (!park) return null

  function open() {
    onDetails?.(park)
  }

  return (
    <article className="dw-grid-card" style={{ cursor: 'pointer' }} onClick={open}>
      <div className="dw-grid-card__media">
        {park.image ? (
          <img
            className="dw-grid-card__image"
            src={park.image}
            alt={park.parkName}
            draggable={false}
          />
        ) : (
          <div className="dw-grid-card__image" aria-hidden="true" />
        )}
        {park.category ? <span className="dw-grid-card__badge">{park.category}</span> : null}
      </div>

      <div className="dw-grid-card__body">
        <h3 className="dw-grid-card__title">{park.parkName}</h3>
        <p className="dw-grid-card__desc">{park.description}</p>

        <div className="dw-grid-card__divider" />

        <div className="dw-grid-card__footer">
          {park.price != null ? (
            <div className="dw-price dw-price--grid">
              <span className="dw-price__label">From</span>
              <span className="dw-price__value">{formatParkPrice(park.price)}</span>
            </div>
          ) : (
            <span />
          )}
          <button
            type="button"
            className="dw-details dw-details--soft"
            onClick={(event) => {
              event.stopPropagation()
              open()
            }}
          >
            Details
          </button>
        </div>
      </div>
    </article>
  )
}
