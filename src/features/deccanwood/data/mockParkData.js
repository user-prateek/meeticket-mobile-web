import deccanWoodsImg from '../../../assets/deccanwood/deccan-woods.png'
import gondugudaSafariImg from '../../../assets/deccanwood/gonduguda-safari.png'
import blackberryCampImg from '../../../assets/deccanwood/blackberry-camp.png'
import laknavaramCampImg from '../../../assets/deccanwood/laknavaram-camp.png'
import masjidgaddaCampImg from '../../../assets/deccanwood/masjidgadda-camp.png'

/**
 * Mock Park / Experience Listing API response.
 * Swap this export for a real API fetch later — keep the same field shape for UI.
 */
export const mockParkData = [
  {
    parkId: '1',
    parkName: 'Deccan Woods & Trails',
    description: 'Lush forest region renowned for rich biodiversity, se...',
    image: deccanWoodsImg,
    category: 'Deccan Woods & Trails',
    filterTags: ['jeep', 'night'],
    price: 1250,
    isFeatured: true,
  },
  {
    parkId: '2',
    parkName: 'Gonduguda Safari of Jannaram',
    description: 'Stargazing wildlife',
    image: gondugudaSafariImg,
    category: 'Night Safari',
    filterTags: ['night'],
    price: 1250,
    isFeatured: false,
  },
  {
    parkId: '3',
    parkName: 'Blackberry Wilderness Camp',
    description: 'Deep forest timber cottages',
    image: blackberryCampImg,
    category: 'Glamping',
    filterTags: ['jeep'],
    price: 2400,
    isFeatured: false,
  },
  {
    parkId: '4',
    parkName: 'Laknavaram Fest Camp',
    description: 'Floating cabins & lake views',
    image: laknavaramCampImg,
    category: 'Lake side',
    filterTags: ['night'],
    price: 1800,
    isFeatured: false,
  },
  {
    parkId: '5',
    parkName: 'Masjidgadda Jungle Camp',
    description: 'Canopy walks & forest trails',
    image: masjidgaddaCampImg,
    category: 'Trek & Canopy',
    filterTags: ['jeep'],
    price: 1600,
    isFeatured: false,
  },
]
