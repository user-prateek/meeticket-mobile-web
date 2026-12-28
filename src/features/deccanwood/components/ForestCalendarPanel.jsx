import { useMemo, useState } from 'react'
import { ForestAppBar } from './ForestAppBar'
import { formatForestDate } from '../lib/bookingState'
import { isoToday, nextDay, resolveStayDates } from '../lib/stayPrice'
import '../../../pages/ForestCalendarPage.css'

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function toIso(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function parseIso(iso) {
  if (!iso) return null
  const date = new Date(`${iso}T12:00:00`)
  return Number.isNaN(date.getTime()) ? null : date
}

export function buildCalendarMonths(startYear, startMonth, count = 6) {
  const months = []
  for (let i = 0; i < count; i += 1) {
    const date = new Date(startYear, startMonth + i, 1)
    const year = date.getFullYear()
    const month = date.getMonth()
    const daysInMonth = new Date(year, month + 1, 0).getDate()
    const startWeekday = new Date(year, month, 1).getDay()
    const days = []
    for (let pad = 0; pad < startWeekday; pad += 1) days.push(null)
    for (let day = 1; day <= daysInMonth; day += 1) {
      days.push(new Date(year, month, day))
    }
    months.push({
      key: `${year}-${month}`,
      label: date.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }),
      days,
    })
  }
  return months
}

function nightsBetween(checkIn, checkOut) {
  const a = parseIso(checkIn)
  const b = parseIso(checkOut)
  if (!a || !b) return 0
  return Math.max(0, Math.round((b - a) / 86400000))
}

function formatDayPrice(price) {
  const value = Number(price)
  if (!Number.isFinite(value)) return ''
  return `₹${value}`
}

/**
 * Shared 6-month vertical calendar (page or popup).
 * priceByDate: { 'YYYY-MM-DD': number }
 */
export function ForestCalendarPanel({
  title = 'Starting Date',
  initialCheckIn = null,
  initialCheckOut = null,
  monthCount = 6,
  startFrom,
  priceByDate = null,
  onBack,
  onApply,
  popup = false,
}) {
  const today = isoToday()
  const initialDates = resolveStayDates(initialCheckIn, initialCheckOut, today)
  const [checkIn, setCheckIn] = useState(initialDates.checkIn)
  const [checkOut, setCheckOut] = useState(initialDates.checkOut)

  const months = useMemo(() => {
    const base = startFrom || parseIso(initialDates.checkIn) || new Date()
    return buildCalendarMonths(base.getFullYear(), base.getMonth(), monthCount)
  }, [initialDates.checkIn, monthCount, startFrom])

  const nights = nightsBetween(checkIn, checkOut)

  function reset() {
    setCheckIn(null)
    setCheckOut(null)
  }

  function selectDay(date) {
    if (!date) return
    const iso = toIso(date)
    if (iso < today) return
    if (!checkIn || (checkIn && checkOut)) {
      setCheckIn(iso)
      setCheckOut(null)
      return
    }
    if (iso <= checkIn) {
      setCheckIn(iso)
      setCheckOut(null)
      return
    }
    setCheckOut(iso)
  }

  function dayClass(date) {
    if (!date) return 'dw-cal__day is-empty'
    const iso = toIso(date)
    const isSunday = date.getDay() === 0
    const classes = ['dw-cal__day']
    if (priceByDate) classes.push('has-price')
    if (isSunday) classes.push('is-sunday')
    if (iso < today) classes.push('is-past')
    if (iso === checkIn) classes.push('is-start')
    if (iso === checkOut) classes.push('is-end')
    if (checkIn && checkOut && iso > checkIn && iso < checkOut) classes.push('is-in-range')
    if (iso === checkIn || iso === checkOut) classes.push('is-selected')
    return classes.join(' ')
  }

  function confirm() {
    if (!checkIn || checkIn < today) return
    const nextOut = checkOut && checkOut > checkIn ? checkOut : nextDay(checkIn)
    onApply?.({
      checkIn,
      checkOut: nextOut,
      nights: Math.max(1, nightsBetween(checkIn, nextOut)),
      price: priceByDate?.[checkIn] ?? null,
    })
  }

  return (
    <section className={`dw-cal${popup ? ' dw-cal--popup' : ''}`}>
      <ForestAppBar
        title={title}
        onBack={onBack}
        right={
          <button type="button" className="dw-appbar__ghost" onClick={reset}>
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
        {months.map((month) => (
          <section key={month.key} className="dw-cal__month">
            <h2>{month.label}</h2>
            <div className="dw-cal__grid">
              {month.days.map((date, index) => {
                const iso = date ? toIso(date) : null
                const price = iso && priceByDate ? priceByDate[iso] : null
                return (
                  <button
                    key={`${month.key}-${index}`}
                    type="button"
                    className={dayClass(date)}
                    disabled={!date || (iso != null && iso < today)}
                    onClick={() => selectDay(date)}
                  >
                    {date ? (
                      <>
                        <span className="dw-cal__day-num">{date.getDate()}</span>
                        {priceByDate ? (
                          <span className="dw-cal__day-price">{formatDayPrice(price)}</span>
                        ) : null}
                      </>
                    ) : null}
                  </button>
                )
              })}
            </div>
          </section>
        ))}
      </div>

      <div className="dw-cal__footer">
        <div className="dw-cal__summary">
          <div>
            <span className="dw-cal__label">Check-in</span>
            <strong>{formatForestDate(checkIn)}</strong>
          </div>
          <span className="dw-cal__arrow" aria-hidden="true">
            →
          </span>
          <div>
            <span className="dw-cal__label">Check-out</span>
            <strong>{formatForestDate(checkOut || checkIn)}</strong>
          </div>
          <div className="dw-cal__nights">
            {Math.max(1, nights || 1)} Night{Math.max(1, nights || 1) === 1 ? '' : 's'}
          </div>
        </div>
        <button type="button" className="dw-cal__confirm" disabled={!checkIn} onClick={confirm}>
          Apply Dates
        </button>
      </div>
    </section>
  )
}
