import { FoldedMapIcon } from '../icons'
import { mapsUrlForDestination } from '../../utils/filterDestinations'

export function ViewOnMapButton({ destination, className = '' }) {
  const href = mapsUrlForDestination(destination)

  return (
    <a
      className={`dw-map-btn${className ? ` ${className}` : ''}`}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(event) => event.stopPropagation()}
    >
      <FoldedMapIcon size={14} />
      <span>View on Map</span>
    </a>
  )
}
