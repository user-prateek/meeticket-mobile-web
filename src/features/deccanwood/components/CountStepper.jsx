export function CountStepper({
  icon,
  title,
  subtitle,
  value,
  min = 1,
  max = 10,
  onChange,
  className = '',
}) {
  const current = Number(value) || min

  function bump(delta) {
    const next = Math.min(max, Math.max(min, current + delta))
    onChange?.(next)
  }

  return (
    <div className={`dw-stepper ${className}`.trim()}>
      <div className="dw-stepper__lead">
        {icon ? <span className="dw-stepper__icon">{icon}</span> : null}
        <div className="dw-stepper__copy">
          <p className="dw-stepper__title">{title}</p>
          {subtitle ? <p className="dw-stepper__subtitle">{subtitle}</p> : null}
        </div>
      </div>
      <div className="dw-stepper__controls">
        <button
          type="button"
          className="dw-stepper__btn"
          aria-label={`Decrease ${title}`}
          disabled={current <= min}
          onClick={() => bump(-1)}
        >
          −
        </button>
        <span className="dw-stepper__value">{current}</span>
        <button
          type="button"
          className="dw-stepper__btn"
          aria-label={`Increase ${title}`}
          disabled={current >= max}
          onClick={() => bump(1)}
        >
          +
        </button>
      </div>
    </div>
  )
}
