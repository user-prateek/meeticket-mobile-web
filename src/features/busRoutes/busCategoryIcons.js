import cityOrdinary from '../../assets/bus-categories/city-ordinary.png'
import eCityOrdinary from '../../assets/bus-categories/e-city-ordinary.png'
import metroExpress from '../../assets/bus-categories/metro-express.png'
import pushpak from '../../assets/bus-categories/pushpak.png'
import metroDeluxe from '../../assets/bus-categories/metro-deluxe.png'
import eMetroExpress from '../../assets/bus-categories/e-metro-express.png'
import eMetroAc from '../../assets/bus-categories/e-metro-ac.png'

/**
 * TGSRTC service-category → isometric bus art (shared Figma sheet).
 *
 * | Category        | Icon              |
 * |-----------------|-------------------|
 * | City ordinary   | red roof / white  |
 * | E city ordinary | red roof / green  |
 * | Metro express   | blue roof / white |
 * | Pushpak         | green body        |
 * | Metro deluxe    | cyan body / white |
 * | E Metro express | green roof / blue |
 * | E Metro AC      | green roof / white|
 *
 * Match electric + named types before generic Ordinary / Express / AC.
 */
const CATEGORY_ICONS = [
  {
    id: 'e-metro-ac',
    src: eMetroAc,
    test: (key) => /\bE[\s-]*METRO[\s-]*(AC|A\/C)\b/.test(key),
  },
  {
    id: 'e-metro-express',
    src: eMetroExpress,
    test: (key) => /\bE[\s-]*METRO[\s-]*EXPRESS\b/.test(key),
  },
  {
    id: 'e-city-ordinary',
    src: eCityOrdinary,
    test: (key) => /\bE[\s-]*CITY[\s-]*ORDINARY\b/.test(key),
  },
  {
    id: 'pushpak',
    src: pushpak,
    test: (key) => /\bPUSHPAK\b/.test(key),
  },
  {
    id: 'metro-deluxe',
    src: metroDeluxe,
    test: (key) => /\bDELUXE\b/.test(key),
  },
  {
    id: 'metro-express',
    src: metroExpress,
    test: (key) => /\bEXPRESS\b/.test(key) || /\bMETRO\b/.test(key),
  },
  {
    id: 'city-ordinary',
    src: cityOrdinary,
    test: (key) => /\bORDINARY\b/.test(key) || /\bCITY\b/.test(key),
  },
  {
    // Bare "AC" from list filters / short labels → E Metro AC art.
    id: 'e-metro-ac',
    src: eMetroAc,
    test: (key) => /\bAC\b/.test(key) || /\bA\/C\b/.test(key),
  },
]

const DEFAULT_ICON = cityOrdinary

function categoryKey(category) {
  return String(category || '')
    .trim()
    .toUpperCase()
    .replace(/[_./]+/g, ' ')
    .replace(/\s+/g, ' ')
}

/** Stable icon id for a service category string from the API. */
export function busCategoryIconId(category) {
  const key = categoryKey(category)
  if (!key) return 'city-ordinary'
  const matched = CATEGORY_ICONS.find((entry) => entry.test(key))
  return matched?.id || 'city-ordinary'
}

/** PNG URL for map markers / list accents. */
export function busCategoryIconSrc(category) {
  const key = categoryKey(category)
  if (!key) return DEFAULT_ICON
  const matched = CATEGORY_ICONS.find((entry) => entry.test(key))
  return matched?.src || DEFAULT_ICON
}
