function text(...values) {
  for (const value of values) {
    const next = String(value ?? '').trim()
    if (next) return next
  }
  return ''
}

function num(value) {
  if (value == null || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

function bool(value, fallback = false) {
  if (value == null || value === '') return fallback
  if (typeof value === 'boolean') return value
  const raw = String(value).trim().toLowerCase()
  if (['true', '1', 'yes'].includes(raw)) return true
  if (['false', '0', 'no'].includes(raw)) return false
  return fallback
}

export function isDeccanwoodPark(park) {
  const hay = `${park?.name || ''} ${park?.displayName || ''} ${park?.parkName || ''}`.toLowerCase()
  return hay.includes('deccan wood')
}

export function mapNatureCamp(row) {
  const parkId = text(row?.id, row?.parkId, row?.Id)
  const name = text(row?.displayName, row?.name, row?.parkName, row?.DisplayName, row?.Name)
  const image = text(row?.imageUrl, row?.image, row?.ImageUrl)
  const price = num(row?.startingPrice ?? row?.price ?? row?.fromPrice ?? row?.minAmount)
  const rating = num(row?.rating ?? row?.Rating)
  const reviewCount = num(row?.reviewCount ?? row?.reviews ?? row?.ReviewCount)
  const distance = text(row?.distance, row?.Distance, row?.city, row?.City)
  const category = text(row?.category, row?.Category, row?.city, row?.City)
  const isActive = bool(row?.isActive ?? row?.IsActive, true)
  const featured = isDeccanwoodPark({ name, displayName: row?.displayName, parkName: name })

  return {
    parkId,
    parkName: name,
    displayName: text(row?.displayName, row?.DisplayName, name),
    name: text(row?.name, row?.Name, name),
    description: text(row?.description, row?.Description, row?.city, row?.City),
    image,
    category,
    filterTags: [],
    price,
    isFeatured: featured,
    isDeccanwood: featured,
    rating,
    reviewCount,
    distance,
    city: text(row?.city, row?.City),
    latitude: num(row?.latitude ?? row?.Latitude),
    longitude: num(row?.longitude ?? row?.Longitude),
    departmentId: row?.departmentId ?? row?.DepartmentId ?? null,
    isActive,
  }
}

function mapVariant(row) {
  return {
    id: text(row?.id, row?.Id),
    name: text(row?.displayName, row?.name, row?.DisplayName, row?.Name),
    displayName: text(row?.displayName, row?.DisplayName),
    description: text(row?.description, row?.Description),
    amount: Math.max(0, num(row?.amount ?? row?.Amount) || 0),
    isActive: bool(row?.isActive ?? row?.IsActive, true),
    isPriceFixed: bool(row?.isPriceFixed ?? row?.IsPriceFixed, true),
  }
}

function mapService(row) {
  const variants = Array.isArray(row?.serviceVarient)
    ? row.serviceVarient
    : Array.isArray(row?.serviceVariant)
      ? row.serviceVariant
      : Array.isArray(row?.ServiceVarient)
        ? row.ServiceVarient
        : []
  return {
    id: text(row?.id, row?.Id),
    name: text(row?.displayName, row?.name, row?.DisplayName, row?.Name),
    displayName: text(row?.displayName, row?.DisplayName),
    isActive: bool(row?.isActive ?? row?.IsActive, true),
    limit: num(row?.limit ?? row?.Limit),
    variants: variants.map(mapVariant).filter((item) => item.id && item.isActive),
  }
}

function mapFacility(row) {
  const services = Array.isArray(row?.service)
    ? row.service
    : Array.isArray(row?.services)
      ? row.services
      : Array.isArray(row?.Service)
        ? row.Service
        : []
  return {
    id: text(row?.id, row?.Id),
    name: text(row?.displayName, row?.name, row?.DisplayName, row?.Name),
    displayName: text(row?.displayName, row?.DisplayName),
    openTime: text(row?.openTime, row?.OpenTime),
    closeTime: text(row?.closeTime, row?.CloseTime),
    description: text(row?.description, row?.Description),
    allowedDays: row?.allowedDays ?? row?.AllowedDays ?? null,
    services: services.map(mapService).filter((item) => item.id && item.isActive && item.variants.length),
  }
}

export function mapParkDetails(detail, parkId) {
  const facilities = Array.isArray(detail?.facility)
    ? detail.facility
    : Array.isArray(detail?.facilities)
      ? detail.facilities
      : Array.isArray(detail?.Facility)
        ? detail.Facility
        : []
  return {
    parkId: text(detail?.id, detail?.parkId, parkId),
    parkName: text(detail?.displayName, detail?.name, detail?.parkName, detail?.Name),
    description: text(detail?.description, detail?.Description),
    openTime: text(detail?.openTime, detail?.OpenTime),
    closeTime: text(detail?.closeTime, detail?.CloseTime),
    latitude: num(detail?.latitude ?? detail?.Latitude),
    longitude: num(detail?.longitude ?? detail?.Longitude),
    refundPolicy: text(
      detail?.refundPolicy,
      detail?.cancellationPolicy,
      detail?.RefundPolicy,
      detail?.CancellationPolicy,
    ),
    facilities: facilities.map(mapFacility).filter((item) => item.id && item.services.length),
  }
}

function asDateList(value) {
  if (!Array.isArray(value)) return []
  return value
}

export function mapParkHolidays(detail) {
  return {
    bookingAvailability: num(detail?.bookingAvailability ?? detail?.BookingAvailability) || 0,
    holidays: asDateList(detail?.holidays ?? detail?.Holidays),
    recurringHoliday: asDateList(detail?.recurringHoliday ?? detail?.RecurringHoliday),
  }
}

function mapTicketLine(row) {
  const quantity = Math.max(0, num(row?.quantity ?? row?.Quantity) || 0)
  const unitAmount = num(row?.amount ?? row?.unitAmount ?? row?.Amount) || 0
  const total = num(row?.totalAmount ?? row?.TotalAmount)
  return {
    id: text(row?.id, row?.Id),
    facilityId: text(row?.facilityId, row?.FacilityId),
    facilityName: text(row?.facilityName, row?.FacilityName, 'Facility'),
    serviceId: text(row?.serviceId, row?.ServiceId),
    serviceName: text(row?.serviceName, row?.ServiceName),
    serviceVarientId: text(row?.serviceVariantId, row?.serviceVarientId, row?.ServiceVariantId),
    variantName: text(row?.serviceVariantName, row?.serviceVarientName, row?.variantName),
    slotName: text(row?.slotName, row?.SlotName),
    quantity,
    unitAmount,
    totalAmount: total ?? quantity * unitAmount,
  }
}

export function groupTicketLines(lines = []) {
  const groups = new Map()
  for (const line of lines) {
    const key = line.facilityId || line.facilityName
    if (!groups.has(key)) {
      groups.set(key, { id: key, name: line.facilityName, lines: [], totalAmount: 0 })
    }
    const group = groups.get(key)
    group.lines.push(line)
    group.totalAmount += line.totalAmount
  }
  return [...groups.values()]
}

export function mapTicketDetails(detail, fallbackBookingId = '') {
  const row = detail && typeof detail === 'object' ? detail : {}
  const rawLines = row.bookingDetails ?? row.BookingDetails ?? []
  const lines = (Array.isArray(rawLines) ? rawLines : []).map(mapTicketLine)
  const lineTotal = lines.reduce((sum, line) => sum + line.totalAmount, 0)
  return {
    bookingId: text(row.bookingId, row.id, row.Id, fallbackBookingId),
    orderId: text(row.paymentOrderId, row.orderId, row.PaymentOrderId),
    parkId: text(row.parkId, row.ParkId),
    parkName: text(row.parkName, row.ParkName),
    bookingDate: text(row.bookingDate, row.BookingDate),
    createdDate: text(row.createdDate, row.CreatedDate),
    qrCode: text(row.binaryQRCode, row.BinaryQRCode),
    totalAmount: num(row.totalAmount ?? row.TotalAmount) ?? lineTotal,
    ticketCount: lines.reduce((sum, line) => sum + line.quantity, 0),
    lines,
    facilities: groupTicketLines(lines),
  }
}

export function parkQrSrc(value) {
  const raw = String(value || '').trim()
  if (!raw) return ''
  if (raw.startsWith('data:')) return raw
  return `data:image/png;base64,${raw}`
}
