import { busCategoryIconSrc } from './busCategoryIcons'
import {
  BUS_BODY_LENGTH_PX,
  BUS_BODY_WIDTH_PX,
  busMarkerFill,
  busMarkerRotationDeg,
  equilateralHeightPx,
} from './busMarker'
import './BusRouteMarker.css'

/**
 * Composite live-bus marker: equilateral nose + top-down bus in one SVG.
 *
 * viewBox is symmetric about the bus center (0,0) so CSS
 * `translate(-50%,-50%) rotate(heading)` pivots on the vehicle, not the
 * triangle. Local forward = −Y (up) before rotation.
 */
export function BusRouteMarker({
  code = '',
  label = '',
  category = '',
  heading = null,
  showDirection = false,
  className = 'brm',
  onSelect,
}) {
  const face = Boolean(showDirection) && Number.isFinite(Number(heading))
  const rotation = busMarkerRotationDeg(heading, { face })
  const fill = busMarkerFill(category)
  const tagIcon = busCategoryIconSrc(category)
  const tag = label || code
  const clickable = typeof onSelect === 'function'

  const W = BUS_BODY_WIDTH_PX
  const L = BUS_BODY_LENGTH_PX
  const noseH = equilateralHeightPx(W)
  const halfW = W / 2
  const halfL = L / 2
  const noseBaseY = -halfL
  const noseApexY = -halfL - noseH

  // Symmetric bounds around bus center so element 50%/50% === (0,0).
  const pad = 2
  const extentX = halfW + pad
  const extentY = Math.max(halfL, face ? halfL + noseH : halfL) + pad
  const vbMinX = -extentX
  const vbMinY = -extentY
  const vbW = extentX * 2
  const vbH = extentY * 2

  function handleActivate(event) {
    if (!clickable) return
    event.preventDefault()
    event.stopPropagation()
    onSelect()
  }

  return (
    <div
      className={`${className}${clickable ? ' is-clickable' : ''}`}
      role={clickable ? 'button' : 'img'}
      tabIndex={clickable ? 0 : undefined}
      aria-label={`Bus ${code || label || ''}${category ? `, ${category}` : ''}`}
      onClick={clickable ? handleActivate : undefined}
      onKeyDown={
        clickable
          ? (event) => {
              if (event.key === 'Enter' || event.key === ' ') handleActivate(event)
            }
          : undefined
      }
    >
      {tag ? (
        <span className="brm__tag">
          <img className="brm__tag-icon" src={tagIcon} alt="" aria-hidden="true" />
          {tag}
        </span>
      ) : null}

      <svg
        className="brm__mark"
        width={vbW}
        height={vbH}
        viewBox={`${vbMinX} ${vbMinY} ${vbW} ${vbH}`}
        aria-hidden="true"
        style={{ transform: `translate(-50%, -50%) rotate(${rotation}deg)` }}
      >
        {face ? (
          <path
            d={`M0 ${noseApexY} L${halfW} ${noseBaseY} L${-halfW} ${noseBaseY} Z`}
            fill="#060496"
            stroke="#fff"
            strokeWidth="1"
            strokeLinejoin="round"
          />
        ) : null}

        <rect
          x={-halfW}
          y={-halfL}
          width={W}
          height={L}
          rx="4"
          ry="4"
          fill={fill}
          stroke="#fff"
          strokeWidth="1.4"
        />
        <rect x={-halfW + 3} y={-halfL + 3} width={W - 6} height={6} rx="1.2" fill="rgba(255,255,255,0.9)" />
        <rect x={-halfW + 3} y={-halfL + 12} width={W - 6} height={4} rx="1" fill="rgba(255,255,255,0.35)" />
        <rect x={-halfW + 3} y={-halfL + 18} width={W - 6} height={4} rx="1" fill="rgba(255,255,255,0.35)" />
      </svg>
    </div>
  )
}
