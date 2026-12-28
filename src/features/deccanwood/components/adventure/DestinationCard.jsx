import { LocationPinIcon } from '../icons'
import { DestinationDateSelector } from './DestinationDateSelector'
import { PackageImageSlider } from './PackageImageSlider'
import { ViewOnMapButton } from './ViewOnMapButton'

export function DestinationCard({
  destination,
  selected = false,
  selectedDateId,
  onSelectDate,
  onSelect,
  onOpenCalendar,
}) {
  if (!destination) return null

  const availability = destination.availability || []
  const images =
    destination.images?.length > 0
      ? destination.images
      : destination.image
        ? [destination.image]
        : []
  const locationLabel =
    destination.location?.label ||
    [destination.location?.area, destination.location?.district].filter(Boolean).join(', ')
  const lat = destination.location?.lat
  const lng = destination.location?.lng
  const hasMap = Number.isFinite(lat) && Number.isFinite(lng)

  function handleSelect() {
    onSelect?.(destination, selectedDateId)
  }

  return (
    <article className={`dw-adv-card${selected ? ' is-selected' : ''}`}>
      <div className="dw-adv-card__media">
        <PackageImageSlider
          images={images}
          alt={`Select ${destination.name}`}
          onSelect={handleSelect}
        />

        {hasMap ? (
          <div className="dw-adv-card__map">
            <ViewOnMapButton destination={destination} />
          </div>
        ) : null}
      </div>

      <div className="dw-adv-card__body">
        <button type="button" className="dw-adv-card__select" onClick={handleSelect}>
          <h2 className="dw-adv-card__title">{destination.name}</h2>
          {locationLabel ? (
            <p className="dw-adv-card__location">
              <LocationPinIcon size={15} />
              <span>{locationLabel}</span>
            </p>
          ) : null}
        </button>

        <DestinationDateSelector
          availability={availability}
          selectedDateId={selectedDateId}
          onSelect={(slot) => onSelectDate?.(destination.id, slot)}
          onOpenCalendar={() => onOpenCalendar?.(destination)}
        />
      </div>
    </article>
  )
}
