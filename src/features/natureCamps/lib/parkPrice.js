import { groupTicketLines } from './parkMap'

export const AC_SERVICE_ID = 'd8f18b23-d227-46eb-bd56-2d5c45d9026a'
export const NON_AC_SERVICE_ID = '31d60fae-7275-4097-9b25-3a1d4af30fb1'
export const GUIDE_FACILITY_ID = 'ff1c0dea-2495-44ad-818a-91486b3e8f91'

export function emptySelection() {
  return {}
}

export function selectionKey(facilityId, serviceId, variantId) {
  return `${facilityId}::${serviceId}::${variantId}`
}

export function lineAmount(line) {
  const qty = Math.max(0, Number(line?.quantity) || 0)
  const unit = Math.max(0, Number(line?.unitAmount) || 0)
  return qty * unit
}

export function selectedLines(selection = {}) {
  return Object.values(selection).filter((line) => Number(line?.quantity) > 0)
}

export function facilitySubtotal(selection, facilityId) {
  return selectedLines(selection)
    .filter((line) => String(line.facilityId) === String(facilityId))
    .reduce((sum, line) => sum + lineAmount(line), 0)
}

export function grandTotal(selection) {
  return selectedLines(selection).reduce((sum, line) => sum + lineAmount(line), 0)
}

export function ticketCount(selection) {
  return selectedLines(selection).reduce((sum, line) => sum + (Number(line.quantity) || 0), 0)
}

export function toBookingDetails(selection) {
  return selectedLines(selection).map((line) => ({
    quantity: Number(line.quantity) || 0,
    unitAmount: Number(line.unitAmount) || 0,
    facilityId: String(line.facilityId || ''),
    serviceId: String(line.serviceId || ''),
    serviceVarientId: String(line.serviceVarientId || ''),
    qrcode: '',
    slotId: '',
    languageId: '',
    groupId: '',
  }))
}

export function clearService(selection, serviceId) {
  const next = { ...selection }
  for (const [key, line] of Object.entries(next)) {
    if (String(line.serviceId) === String(serviceId)) delete next[key]
  }
  return next
}

export function applyExclusiveSafari(selection, serviceId) {
  if (String(serviceId) === AC_SERVICE_ID) return clearService(selection, NON_AC_SERVICE_ID)
  if (String(serviceId) === NON_AC_SERVICE_ID) return clearService(selection, AC_SERVICE_ID)
  return { ...selection }
}

const UNLIMITED_MAX = 20

export function hasServiceLimit(service) {
  return service?.limit != null && Number(service.limit) >= 0
}

/** Remaining tickets this variant may hold within its service limit. */
export function variantMax(selection, service, key) {
  if (!hasServiceLimit(service)) return UNLIMITED_MAX
  const used = Object.entries(selection || {}).reduce((sum, [otherKey, line]) => {
    if (otherKey === key || String(line?.serviceId) !== String(service.id)) return sum
    return sum + (Number(line?.quantity) || 0)
  }, 0)
  return Math.max(0, Number(service.limit) - used)
}

export function updateSelection(selection, facility, service, variant, quantity) {
  const key = selectionKey(facility.id, service.id, variant.id)
  const max = variant.isPriceFixed ? Math.min(1, variantMax(selection, service, key)) : variantMax(selection, service, key)
  const qty = Math.max(0, Math.min(max, Math.floor(Number(quantity) || 0)))
  if (qty <= 0) {
    const next = { ...selection }
    delete next[key]
    return next
  }
  return {
    ...applyExclusiveSafari(selection, service.id),
    [key]: {
      quantity: qty,
      unitAmount: Number(variant.amount) || 0,
      facilityId: facility.id,
      serviceId: service.id,
      serviceVarientId: variant.id,
      facilityName: facility.name,
      serviceName: service.name,
      variantName: variant.name,
    },
  }
}

/** Keep only selections that are still offered, using the latest API prices. */
export function reconcileSelection(selection, facilities = []) {
  let next = {}
  for (const facility of facilities) {
    for (const service of facility.services) {
      for (const variant of service.variants) {
        const qty = Number(selection?.[selectionKey(facility.id, service.id, variant.id)]?.quantity) || 0
        if (qty > 0) next = updateSelection(next, facility, service, variant, qty)
      }
    }
  }
  return next
}

export function selectionGroups(selection) {
  return groupTicketLines(
    selectedLines(selection).map((line) => ({ ...line, totalAmount: lineAmount(line) })),
  )
}

export function formatParkMoney(amount) {
  const value = Number(amount)
  if (!Number.isFinite(value)) return '₹0'
  return `₹${Number.isInteger(value) ? value : value.toFixed(2)}`
}

export function guideSelectionError(selection, facilities = []) {
  const guide = facilities.find((item) => String(item.id) === GUIDE_FACILITY_ID)
  if (!guide) return ''
  const lines = selectedLines(selection).filter((line) => String(line.facilityId) === GUIDE_FACILITY_ID)
  if (!lines.length) return ''
  const incomplete = lines.some((line) => !(Number(line.quantity) > 0) || !(Number(line.unitAmount) >= 0))
  return incomplete ? 'Complete the guide ticket selection to continue.' : ''
}
