import { formatForestMoney } from '../lib/bookingState'

export function BookingFooterBar({
  amount,
  summary,
  ctaLabel = 'Proceed to Book',
  onCta,
  disabled = false,
}) {
  return (
    <div className="dw-book-footer">
      <div className="dw-book-footer__price">
        <strong>{formatForestMoney(amount)}</strong>
        {summary ? <span>{summary}</span> : null}
      </div>
      <button type="button" className="dw-book-footer__cta" disabled={disabled} onClick={onCta}>
        {ctaLabel}
      </button>
    </div>
  )
}
