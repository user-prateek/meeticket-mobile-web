import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronIcon } from '../../../../components/icons'
import { CalendarIcon } from '../icons'
import { isoToday } from '../../lib/stayPrice'
import { formatAvailabilityDate } from '../../utils/filterDestinations'

export function DestinationDateSelector({
  availability = [],
  selectedDateId,
  onSelect,
  onOpenCalendar,
}) {
  const scrollerRef = useRef(null)
  const [monthYear, setMonthYear] = useState('')
  const today = isoToday()
  const upcoming = useMemo(
    () => availability.filter((row) => String(row.date || '') >= today),
    [availability, today],
  )

  useEffect(() => {
    if (!upcoming.length) {
      setMonthYear('')
      return
    }
    const selected = upcoming.find((row) => row.id === selectedDateId) || upcoming[0]
    setMonthYear(formatAvailabilityDate(selected.date).monthYear)
  }, [upcoming, selectedDateId])

  if (!upcoming.length) {
    return <p className="dw-adv-dates__empty">No dates available</p>
  }

  function updateMonthFromScroll() {
    const node = scrollerRef.current
    if (!node) return
    const slots = Array.from(node.querySelectorAll('[data-date]'))
    if (!slots.length) return
    const mid = node.scrollLeft + node.clientWidth / 2
    let closest = slots[0]
    let best = Infinity
    for (const slot of slots) {
      const center = slot.offsetLeft + slot.offsetWidth / 2
      const distance = Math.abs(center - mid)
      if (distance < best) {
        best = distance
        closest = slot
      }
    }
    const iso = closest.getAttribute('data-date')
    if (iso) setMonthYear(formatAvailabilityDate(iso).monthYear)
  }

  function scrollBy(direction) {
    const node = scrollerRef.current
    if (!node) return
    node.scrollBy({ left: direction * 140, behavior: 'smooth' })
  }

  return (
    <div className="dw-adv-dates">
      <button
        type="button"
        className="dw-adv-dates__month"
        aria-label="Open calendar"
        onClick={(event) => {
          event.stopPropagation()
          onOpenCalendar?.()
        }}
      >
        <span className="dw-adv-dates__month-icon">
          <CalendarIcon size={18} />
        </span>
        <span className="dw-adv-dates__month-label">{monthYear}</span>
      </button>

      <button
        type="button"
        className="dw-adv-dates__nav"
        aria-label="Previous dates"
        onClick={(event) => {
          event.stopPropagation()
          scrollBy(-1)
        }}
      >
        <ChevronIcon direction="left" size={14} />
      </button>

      <div
        ref={scrollerRef}
        className="dw-adv-dates__scroller"
        role="listbox"
        aria-label="Available dates"
        onScroll={updateMonthFromScroll}
      >
        {upcoming.map((slot) => {
          const parts = formatAvailabilityDate(slot.date)
          const selected = selectedDateId === slot.id
          return (
            <button
              key={slot.id}
              type="button"
              role="option"
              data-date={slot.date}
              aria-selected={selected}
              className={`dw-adv-dates__slot${selected ? ' is-selected' : ''}`}
              disabled={!slot.available}
              onClick={(event) => {
                event.stopPropagation()
                onSelect?.(slot)
              }}
            >
              <span className="dw-adv-dates__label">{parts.dateLabel}</span>
            </button>
          )
        })}
      </div>

      <button
        type="button"
        className="dw-adv-dates__nav"
        aria-label="Next dates"
        onClick={(event) => {
          event.stopPropagation()
          scrollBy(1)
        }}
      >
        <ChevronIcon direction="right" size={14} />
      </button>
    </div>
  )
}
