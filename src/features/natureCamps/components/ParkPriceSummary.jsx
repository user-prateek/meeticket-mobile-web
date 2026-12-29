import { formatParkMoney } from '../lib/parkPrice'
import './parkComponents.css'

export function ParkPriceSummary({ title = 'Price Summary', groups = [], totalAmount = 0 }) {
  return (
    <section className="dw-price-card nc-price">
      <h3 className="dw-price-card__title">{title}</h3>
      {groups.map((group) => (
        <div key={group.id} className="nc-price__group">
          <div className="nc-price__facility">
            <strong>{group.name}</strong>
            <span>{formatParkMoney(group.totalAmount)}</span>
          </div>
          {group.lines.map((line) => (
            <div key={line.id || line.serviceVarientId} className="dw-price-card__row">
              <span>
                {line.serviceName && line.serviceName !== group.name ? `${line.serviceName} · ` : ''}
                {line.variantName || line.serviceName} ({line.quantity} × {formatParkMoney(line.unitAmount)})
              </span>
              <span>{formatParkMoney(line.totalAmount)}</span>
            </div>
          ))}
        </div>
      ))}
      <div className="dw-price-card__total">
        <span>Total Amount</span>
        <strong>{formatParkMoney(totalAmount)}</strong>
      </div>
    </section>
  )
}
