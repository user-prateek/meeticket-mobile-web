import deerForestImg from '../../assets/deccanwood/deer-forest.jpg'
import nightSafariImg from '../../assets/deccanwood/night-safari.jpg'
import glampingImg from '../../assets/deccanwood/glamping.jpg'
import lakeCampImg from '../../assets/deccanwood/lake-camp.jpg'
import jungleTrekImg from '../../assets/deccanwood/jungle-trek.jpg'
import deccanWoodsImg from '../../assets/deccanwood/deccan-woods.png'
import gondugudaImg from '../../assets/deccanwood/gonduguda-safari.png'
import blackberryImg from '../../assets/deccanwood/blackberry-camp.png'

/**
 * Facility / category vocabulary shared by filters and destination cards.
 * Keep ids stable — UI and future APIs should use the same keys.
 */
export const DESTINATION_FACILITIES = [
  { id: 'guided-walks', label: 'Guided Walks' },
  { id: 'safari', label: 'Safari' },
  { id: 'watch-tower', label: 'Watch Tower' },
  { id: 'lake-view', label: 'Lake View' },
  { id: 'cafeteria', label: 'Cafeteria' },
]

/** Horizontally scrollable category chips on the plan-adventure screen. */
export const DESTINATION_CATEGORIES = [
  { id: 'all', label: 'All' },
  ...DESTINATION_FACILITIES,
]

/**
 * Mock Destinations Listing API response.
 * Shape is API-ready: swap this export for a fetch later without rewriting cards.
 */
export const destinationsData = [
  {
    id: 'dest-mrugavani',
    parkId: '1',
    name: 'Mrugavani National Park',
    description:
      'Urban wildlife sanctuary with guided trails, safari rides, and scenic watch towers amid dry deciduous forest.',
    location: {
      area: 'Chilkur',
      district: 'Rangareddy District',
      label: 'Chilkur, Rangareddy District',
      lat: 17.3235,
      lng: 78.3352,
    },
    image: deerForestImg,
    facilities: ['guided-walks', 'safari', 'watch-tower', 'lake-view', 'cafeteria'],
    packageIds: ['pkg-mrugavani-day', 'pkg-mrugavani-safari'],
  },
  {
    id: 'dest-mahavir',
    parkId: '1',
    name: 'Mahavir Harina Vanasthali National Park',
    description:
      'Home to blackbucks and rich biodiversity near Hyderabad — ideal for nature walks and peaceful lake views.',
    location: {
      area: 'Hayathnagar',
      district: 'Rangareddy District',
      label: 'Hayathnagar, Rangareddy District',
      lat: 17.3421,
      lng: 78.5847,
    },
    image: nightSafariImg,
    facilities: ['guided-walks', 'safari', 'watch-tower', 'lake-view', 'cafeteria'],
    packageIds: ['pkg-mahavir-day', 'pkg-mahavir-cottage'],
  },
  {
    id: 'dest-sanjeevani',
    parkId: '1',
    name: 'Sanjeevani Vanam & Arogya Sanjeevani Vanam',
    description:
      'Healing forest walks and wellness trails with cafeteria stops and elevated watch points.',
    location: {
      area: 'Gurramguda',
      district: 'Rangareddy District',
      label: 'Gurramguda, Rangareddy District',
      lat: 17.3128,
      lng: 78.5654,
    },
    image: glampingImg,
    facilities: ['guided-walks', 'safari', 'watch-tower', 'lake-view', 'cafeteria'],
    packageIds: ['pkg-sanjeevani-walk'],
  },
  {
    id: 'dest-forestrek',
    parkId: '1',
    name: 'Forestrek Park, Chilkur',
    description:
      'Adventure-forward forest park with safari loops, lake lookouts, and family-friendly cafeteria zones.',
    location: {
      area: 'Chilkur',
      district: 'Rangareddy District',
      label: 'Chilkur, Rangareddy District',
      lat: 17.3189,
      lng: 78.3411,
    },
    image: jungleTrekImg,
    facilities: ['guided-walks', 'safari', 'watch-tower', 'lake-view', 'cafeteria'],
    packageIds: ['pkg-forestrek-day', 'pkg-forestrek-safari'],
  },
]

/** Hero / banner asset for the plan-adventure header (Deccan Woods deer). */
export const adventureHeroImage = deccanWoodsImg

/** Thumbnail strip above the packages search bar (matches design). */
export const adventureHeroThumbs = [
  { id: 'thumb-waterfall', image: jungleTrekImg, label: 'Waterfall' },
  { id: 'thumb-mountain', image: deerForestImg, label: 'Mountains' },
  { id: 'thumb-lake', image: lakeCampImg, label: 'Lake' },
  { id: 'thumb-rocks', image: gondugudaImg, label: 'Trails' },
  { id: 'thumb-cabin', image: blackberryImg, label: 'Cabin' },
]
