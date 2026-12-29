import { useMemo, useState } from 'react'
import { ForestAppBar } from '../../deccanwood/components/ForestAppBar'
import { buildCalendarMonths } from '../../deccanwood/components/ForestCalendarPanel'
import { formatForestDate } from '../../deccanwood/lib/bookingState'
import {
  HOLIDAY_MESSAGE,
  availableDates,
  isBookableDate,
  isDateBlocked,
  isoDate,
  parseIsoDate,
} from '../lib/parkDates'
import '../../../pages/ForestCalendarPage.css'
import './parkComponents.css'

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export function ParkCalendar({
  parkName = '',
  holidays,
  initialDate = '',
  loading = false,
  error = '',
  onRetry,
  onBack,
  onApply,
  popup = false,
}) {
  const today = isoDate()
  const [picked, setPicked] = useState(null)
  const candidate = picked ?? initialDate
  const selected = isBookableDate(candidate, holidays, today) ? candidate : ''

  const dates = useMemo(() => (holidays ? availableDates(holidays, today) : []), [holidays, today])
  const windowDates = useMemo(() => new Set(dates), [dates])
  const lastDate = dates[dates.length - 1] || today

  const months = useMemo(() => {
    const start = parseIsoDate(today)
    const end = parseIsoDate(lastDate)
    const count =
      (end.getFullYear() - start.getFullYear()) * 12 + (end.getMonth() - start.getMonth()) + 1
    return buildCalendarMonths(start.getFullYear(), start.getMonth(), Math.max(1, count))
  }, [today, lastDate])

  const todayHoliday = holidays ? isDateBlocked(today, holidays) : false
  const noneAvailable = holidays ? !dates.some((iso) => !isDateBlocked(iso, holidays)) : false

  return (
    <section className={`dw-cal nc-cal${popup ? ' dw-cal--popup' : ''}`}>
      <ForestAppBar
        title="Select Date"
        onBack={onBack}
        right={
          <button type="button" className="dw-appbar__ghost" onClick={() => setPicked('')}>
            RESET
          </button>
        }
      />

      <div className="dw-cal__weekdays" aria-hidden="true">
        {WEEKDAYS.map((day) => (
          <span key={day} className={day === 'Sun' || day === 'Sat' ? 'is-weekend' : ''}>
            {day}
          </span>
        ))}
      </div>

      <div className="dw-cal__months">
        {parkName ? <p className="nc-cal__park">{parkName}</p> : null}
        {loading ? (
          <p className="nc-cal__status" role="status">
            Loading available dates…
          </p>
        ) : null}
        {error ? (
          <div className="nc-cal__error" role="alert">
            <p>{error}</p>
            {onRetry ? (
              <button type="button" onClick={onRetry}>
                Try again
              </button>
            ) : null}
          </div>
        ) : null}
        {todayHoliday ? <p className="nc-cal__notice">{HOLIDAY_MESSAGE}</p> : null}
        {noneAvailable && !todayHoliday ? (
          <p className="nc-cal__notice">No booking dates are available for this park.</p>
        ) : null}

        {holidays
          ? months.map((month) => (
              <section key={month.key} className="dw-cal__month">
                <h2>{month.label}</h2>
                <div className="dw-cal__grid">
                  {month.days.map((date, index) => {
                    if (!date) {
                      return (
                        <span key={`${month.key}-${index}`} className="dw-cal__day is-empty" />
                      )
                    }
                    const iso = isoDate(date)
                    const inWindow = windowDates.has(iso)
                    const holiday = inWindow && isDateBlocked(iso, holidays)
                    const disabled = !inWindow || holiday
                    const classes = ['dw-cal__day']
                    if (date.getDay() === 0) classes.push('is-sunday')
                    if (disabled) classes.push('is-past')
                    if (holiday) classes.push('nc-cal__holiday')
                    if (iso === selected) classes.push('is-selected')
                    return (
                      <button
                        key={iso}
                        type="button"
                        className={classes.join(' ')}
                        disabled={disabled}
                        aria-pressed={iso === selected}
                        aria-label={`${formatForestDate(iso)}${holiday ? ', holiday' : ''}`}
                        onClick={() => setPicked(iso)}
                      >
                        <span className="dw-cal__day-num">{date.getDate()}</span>
                      </button>
                    )
                  })}
                </div>
              </section>
            ))
          : null}
      </div>

      <div className="dw-cal__footer">
        <div className="dw-cal__summary">
          <div>
            <span className="dw-cal__label">Booking date</span>
            <strong>{formatForestDate(selected)}</strong>
          </div>
          {holidays ? (
            <div className="dw-cal__nights">Available till {formatForestDate(lastDate)}</div>
          ) : null}
        </div>
        <button
          type="button"
          className="dw-cal__confirm"
          disabled={!selected}
          onClick={() => onApply?.(selected)}
        >
          Continue
        </button>
      </div>
    </section>
  )
}

export function ParkCalendarPopup(props) {
  return (
    <div className="nc-cal-popup" role="dialog" aria-modal="true" aria-label="Select date">
      <ParkCalendar {...props} popup />
    </div>
  )
}
