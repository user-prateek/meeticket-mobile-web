import annualImg from './assets/annual.png'
import halfYearlyImg from './assets/half-yearly.png'
import monthlyImg from './assets/monthly.png'
import quarterlyImg from './assets/quarterly.png'
import { readSelectedWalkerPass } from '../../api/walkerPass'

/** Local thumbnails + UI chrome fallbacks when API data is not yet loaded. */
export const WALKER_PASS_FALLBACK = {
  monthly: {
    id: 'monthly',
    name: "Monthly Walker's Pass",
    price: '—',
    priceNote: '30 Days',
    amount: 0,
    badge: 'MONTHLY',
    category: 'URBAN PARKS & BOTANICAL GARDEN',
    authority: 'GHMC & HMDA',
    serviceTier: 'Walker’s Pass',
    validityScope: 'Until month end',
    rfid: '•••• 4092 RFID',
    colorCode: '#3880FF',
    image: monthlyImg,
    scope: 'City & Sub-Urban Limits',
    feature: 'Valid once a day within park timings',
    footer: 'Most popular',
    descriptionLines: [
      'This Walker’s Pass is issued subject to park rules and regulations.',
      'Valid once a day during notified morning and evening timings.',
      'To be produced on demand and not transferable.',
      'Amount not refundable under any circumstances.',
    ],
  },
  annual: {
    id: 'annual',
    name: "Annual Walker's Pass",
    price: '—',
    priceNote: 'Financial year',
    amount: 0,
    badge: 'ANNUAL',
    category: 'URBAN PARKS & BOTANICAL GARDEN',
    authority: 'GHMC & HMDA',
    serviceTier: 'Walker’s Pass',
    validityScope: '1 Jul – 30 Jun financial year',
    rfid: '•••• 4092 RFID',
    colorCode: '#0B1220',
    image: annualImg,
    scope: 'City & Sub-Urban Limits',
    feature: 'Valid once a day within park timings',
    footer: 'Maximum savings',
    descriptionLines: [
      'This Walker’s Pass is issued subject to park rules and regulations.',
      'Valid once a day during notified morning and evening timings.',
      'To be produced on demand and not transferable.',
      'Amount not refundable under any circumstances.',
    ],
  },
  quarterly: {
    id: 'quarterly',
    name: 'Quarterly Pass',
    price: '—',
    image: quarterlyImg,
    colorCode: '#00684D',
    descriptionLines: [],
  },
  'half-yearly': {
    id: 'half-yearly',
    name: 'Half-Yearly Pass',
    price: '—',
    image: halfYearlyImg,
    colorCode: '#008B8B',
    descriptionLines: [],
  },
}

export function getWalkerPassType(typeId, parkId) {
  const fromSession = readSelectedWalkerPass(typeId, parkId)
  if (fromSession) return fromSession
  return WALKER_PASS_FALLBACK[typeId] || WALKER_PASS_FALLBACK.monthly
}
