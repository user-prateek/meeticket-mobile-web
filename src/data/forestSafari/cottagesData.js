import glampingImg from '../../assets/deccanwood/glamping.jpg'
import lakeCampImg from '../../assets/deccanwood/lake-camp.jpg'
import jungleTrekImg from '../../assets/deccanwood/jungle-trek.jpg'

/**
 * Mock cottages per destination. Swap for API later — keep field shape stable.
 */
export const cottagesData = [
  {
    id: 'cot-mrug-forest',
    destinationId: 'dest-mrugavani',
    name: 'Forest Cottage',
    image: glampingImg,
    guestsLabel: '2-4 Guests',
    specs: '1 Bedroom • AC',
    pricePerNight: 5500,
  },
  {
    id: 'cot-mrug-lake',
    destinationId: 'dest-mrugavani',
    name: 'Lake View Cottage',
    image: lakeCampImg,
    guestsLabel: '2-4 Guests',
    specs: 'View Deck',
    pricePerNight: 6000,
  },
  {
    id: 'cot-mrug-deluxe',
    destinationId: 'dest-mrugavani',
    name: 'Deluxe Cottage',
    image: jungleTrekImg,
    guestsLabel: '4-6 Guests',
    specs: '2 Bedrooms • 2 Floors',
    pricePerNight: 7500,
  },
  {
    id: 'cot-maha-forest',
    destinationId: 'dest-mahavir',
    name: 'Forest Cottage',
    image: glampingImg,
    guestsLabel: '2-4 Guests',
    specs: '1 Bedroom • AC',
    pricePerNight: 5500,
  },
  {
    id: 'cot-maha-lake',
    destinationId: 'dest-mahavir',
    name: 'Lake View Cottage',
    image: lakeCampImg,
    guestsLabel: '2-4 Guests',
    specs: 'View Deck',
    pricePerNight: 6000,
  },
  {
    id: 'cot-maha-deluxe',
    destinationId: 'dest-mahavir',
    name: 'Deluxe Cottage',
    image: jungleTrekImg,
    guestsLabel: '4-6 Guests',
    specs: '2 Bedrooms • 2 Floors',
    pricePerNight: 7500,
  },
  {
    id: 'cot-sanj-forest',
    destinationId: 'dest-sanjeevani',
    name: 'Forest Cottage',
    image: glampingImg,
    guestsLabel: '2-4 Guests',
    specs: '1 Bedroom • AC',
    pricePerNight: 4800,
  },
  {
    id: 'cot-sanj-lake',
    destinationId: 'dest-sanjeevani',
    name: 'Lake View Cottage',
    image: lakeCampImg,
    guestsLabel: '2-4 Guests',
    specs: 'View Deck',
    pricePerNight: 5200,
  },
  {
    id: 'cot-fore-forest',
    destinationId: 'dest-forestrek',
    name: 'Forest Cottage',
    image: glampingImg,
    guestsLabel: '2-4 Guests',
    specs: '1 Bedroom • AC',
    pricePerNight: 5000,
  },
  {
    id: 'cot-fore-deluxe',
    destinationId: 'dest-forestrek',
    name: 'Deluxe Cottage',
    image: jungleTrekImg,
    guestsLabel: '4-6 Guests',
    specs: '2 Bedrooms • 2 Floors',
    pricePerNight: 6800,
  },
]

export const DETAIL_AMENITIES = [
  { id: 'guided-walks', label: 'Guided Walks' },
  { id: 'safari', label: 'Safari Rides' },
  { id: 'watch-tower', label: 'Watch Tower' },
  { id: 'lake-view', label: 'Lake View' },
  { id: 'cafeteria', label: 'Cafeteria Facility' },
  { id: 'nature-trails', label: 'Nature Trails' },
]

export const MAP_LEGEND = [
  { id: 'entrance', label: 'Park Entrance', color: '#e11d48' },
  { id: 'cottages', label: 'Cottages', color: '#2563eb' },
  { id: 'cafeteria', label: 'Cafeteria', color: '#ea580c' },
  { id: 'tower', label: 'Watch Tower', color: '#16a34a' },
  { id: 'safari', label: 'Safari Point', color: '#7c3aed' },
]
