import { formatForestMoney } from '../lib/bookingState'

export function PriceSummaryCard({
  nights = 1,
  cottages = 1,
  guests = 1,
  cottageLine = 0,
  guestLine = 0,
  taxes = 0,
  totalAmount = 0,
}) {
  return (
    <section className="dw-price-card">
      <h3 className="dw-price-card__title">Price Summary</h3>
      <div className="dw-price-card__row">
        <span>
          Cottage Price ({nights} Night{nights === 1 ? '' : 's'} × {cottages} Cottage
          {cottages === 1 ? '' : 's'})
        </span>
        <span>{formatForestMoney(cottageLine)}</span>
      </div>
      <div className="dw-price-card__row">
        <span>
          Guests ({guests} Guest{guests === 1 ? '' : 's'})
        </span>
        <span>{formatForestMoney(guestLine)}</span>
      </div>
      <div className="dw-price-card__row">
        <span>Taxes &amp; Fees</span>
        <span>{formatForestMoney(taxes)}</span>
      </div>
      <div className="dw-price-card__total">
        <span>Total Amount</span>
        <strong>{formatForestMoney(totalAmount)}</strong>
      </div>
    </section>
  )
}
