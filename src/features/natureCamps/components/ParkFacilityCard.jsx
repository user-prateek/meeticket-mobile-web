import { useState } from 'react'
import { CountStepper } from '../../deccanwood/components/CountStepper'
import { formatParkTiming } from '../lib/parkDates'
import {
  facilitySubtotal,
  formatParkMoney,
  hasServiceLimit,
  selectionKey,
  variantMax,
} from '../lib/parkPrice'
import './parkComponents.css'

export function TicketGlyph({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M3 8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4V8Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path d="M14 7v2M14 11v2M14 15v2" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  )
}

export function ParkFacilityCard({ facility, expanded, selection, onToggle, onChange }) {
  const [serviceId, setServiceId] = useState(facility.services[0]?.id)
  const service = facility.services.find((item) => item.id === serviceId) || facility.services[0]
  const subtotal = facilitySubtotal(selection, facility.id)
  const timing = formatParkTiming(facility.openTime, facility.closeTime)
  const limited = hasServiceLimit(service)

  return (
    <article className={`nc-facility${expanded ? ' is-open' : ''}`}>
      <button type="button" className="nc-facility__head" aria-expanded={expanded} onClick={onToggle}>
        <span className="nc-facility__icon">
          <TicketGlyph />
        </span>
        <span className="nc-facility__title">
          <strong>{facility.name}</strong>
          {timing ? <em>{timing}</em> : null}
        </span>
        {!expanded && subtotal > 0 ? (
          <span className="nc-facility__chosen">{formatParkMoney(subtotal)}</span>
        ) : null}
        <svg className="nc-facility__chevron" width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="m6 9 6 6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {expanded && service ? (
        <>
          <div className="nc-facility__body">
            {facility.description ? <p className="nc-facility__desc">{facility.description}</p> : null}
            {facility.services.length > 1 ? (
              <div className="nc-facility__tabs" role="tablist" aria-label={`${facility.name} services`}>
                {facility.services.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={item.id === service.id}
                    className={item.id === service.id ? 'is-selected' : ''}
                    onClick={() => setServiceId(item.id)}
                  >
                    {item.name}
                  </button>
                ))}
              </div>
            ) : null}
            {limited ? (
              <p className="nc-facility__limit">
                {service.limit > 0 ? `Available tickets: ${service.limit}` : 'No tickets available'}
              </p>
            ) : null}

            <div className="nc-facility__list">
              {service.variants.map((variant) => {
                const key = selectionKey(facility.id, service.id, variant.id)
                const qty = Number(selection[key]?.quantity) || 0
                const max = variantMax(selection, service, key)
                const price = formatParkMoney(variant.amount)
                if (variant.isPriceFixed) {
                  return (
                    <label key={variant.id} className={`nc-variant${qty > 0 ? ' is-selected' : ''}`}>
                      <span className="nc-variant__copy">
                        <strong>{variant.name}</strong>
                        <span>{price}</span>
                        {variant.description ? <em>{variant.description}</em> : null}
                      </span>
                      <input
                        type="checkbox"
                        checked={qty > 0}
                        disabled={qty === 0 && max < 1}
                        onChange={(event) =>
                          onChange(facility, service, variant, event.target.checked ? 1 : 0)
                        }
                      />
                    </label>
                  )
                }
                return (
                  <CountStepper
                    key={variant.id}
                    className={`nc-variant-stepper${qty > 0 ? ' is-selected' : ''}`}
                    title={variant.name}
                    subtitle={variant.description ? `${price} · ${variant.description}` : price}
                    value={qty}
                    min={0}
                    max={max}
                    onChange={(value) => onChange(facility, service, variant, value)}
                  />
                )
              })}
            </div>
          </div>
          <div className="nc-facility__sub">
            <span>Sub Total</span>
            <strong>{formatParkMoney(subtotal)}</strong>
          </div>
        </>
      ) : null}
    </article>
  )
}
