export const HOLIDAY_MESSAGE = 'Today is a holiday. Please select another day to book your tickets.'

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']

export function isoDate(date = new Date()) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function parseIsoDate(value) {
  const raw = String(value || '').slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null
  const date = new Date(`${raw}T12:00:00`)
  return Number.isNaN(date.getTime()) ? null : date
}

export function addDays(iso, days) {
  const date = parseIsoDate(iso) || new Date()
  date.setDate(date.getDate() + Number(days || 0))
  return isoDate(date)
}

function dateOnly(value) {
  if (!value) return ''
  if (value instanceof Date) return isoDate(value)
  const raw = String(value)
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10)
  const parsed = new Date(raw)
  return Number.isNaN(parsed.getTime()) ? '' : isoDate(parsed)
}

function weekdayName(iso) {
  const date = parseIsoDate(iso)
  return date ? WEEKDAYS[date.getDay()] : ''
}

function inRange(iso, from, to) {
  const start = dateOnly(from)
  const end = dateOnly(to) || start
  if (!start) return false
  return iso >= start && iso <= end
}

export function isHolidayDate(iso, holidays = []) {
  return holidays.some((row) => {
    if (typeof row === 'string') return dateOnly(row) === iso
    const single = dateOnly(row?.date || row?.holidayDate || row?.fromDate)
    if (row?.fromDate || row?.toDate) return inRange(iso, row.fromDate, row.toDate)
    return single === iso
  })
}

export function isRecurringHoliday(iso, rows = []) {
  const day = weekdayName(iso)
  return rows.some((row) => {
    if (typeof row === 'string') return row.trim().toLowerCase() === day
    const name = String(row?.day || row?.dayName || row?.weekDay || row?.weekday || row?.name || '')
      .trim()
      .toLowerCase()
    if (name && (name === day || name === String(parseIsoDate(iso)?.getDay()))) return true
    const num = Number(row?.dayOfWeek ?? row?.DayOfWeek)
    return Number.isFinite(num) && parseIsoDate(iso)?.getDay() === num
  })
}

export function isDateBlocked(iso, holidayState) {
  return (
    isHolidayDate(iso, holidayState?.holidays) ||
    isRecurringHoliday(iso, holidayState?.recurringHoliday)
  )
}

export function availableDates(holidayState, today = isoDate()) {
  const span = Math.max(0, Number(holidayState?.bookingAvailability) || 0)
  const dates = []
  for (let i = 0; i <= span; i += 1) {
    dates.push(addDays(today, i))
  }
  return dates
}

export function firstBookableDate(holidayState, today = isoDate()) {
  return availableDates(holidayState, today).find((iso) => !isDateBlocked(iso, holidayState)) || ''
}

export function isBookableDate(iso, holidayState, today = isoDate()) {
  if (!iso || !holidayState) return false
  return availableDates(holidayState, today).includes(iso) && !isDateBlocked(iso, holidayState)
}

export function formatParkDate(value) {
  const date = parseIsoDate(value)
  if (!date) return '—'
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

function formatTime(value) {
  const match = /^(\d{1,2}):(\d{2})/.exec(String(value || ''))
  if (!match) return value || ''
  const hours = Number(match[1])
  const suffix = hours >= 12 ? 'PM' : 'AM'
  return `${hours % 12 || 12}:${match[2]} ${suffix}`
}

export function formatParkTiming(open, close) {
  const unset = (value) => !value || /^0?0:00(:00)?$/.test(String(value))
  if (unset(open) && unset(close)) return ''
  return `${formatTime(open) || '—'} – ${formatTime(close) || '—'}`
}

export function facilityAllowedOnDate(facility, iso) {
  const allowed = facility?.allowedDays
  if (allowed == null || allowed === '') return true
  const day = weekdayName(iso)
  const dayNum = parseIsoDate(iso)?.getDay()
  if (Array.isArray(allowed)) {
    if (!allowed.length) return true
    return allowed.some((item) => {
      const value =
        item && typeof item === 'object'
          ? (item.day ?? item.dayName ?? item.weekDay ?? item.weekday ?? item.name ?? item.dayOfWeek)
          : item
      const raw = String(value ?? '').trim().toLowerCase()
      if (!raw) return false
      return raw === day || raw === day.slice(0, 3) || Number(raw) === dayNum
    })
  }
  const raw = String(allowed).toLowerCase()
  if (!raw) return true
  return raw.includes(day) || raw.includes(String(dayNum))
}
