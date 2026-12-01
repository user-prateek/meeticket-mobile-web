/**
 * Top-down live-bus map marker geometry.
 *
 * The marker SVG is authored with local-forward = image-up (toward -Y / top of
 * the viewBox). CSS `rotate(heading)` is clockwise from north, so heading 0°
 * keeps the nose pointing north with no art counter-rotation.
 *
 * Triangle base equals the bus body width (short axis). Height follows the
 * equilateral formula so the nose stays a small attached tip, not a map pin.
 */

/** Bus body width in marker SVG units / CSS px — also the triangle base. */
export const BUS_BODY_WIDTH_PX = 18

/** Bus body length along the travel axis. */
export const BUS_BODY_LENGTH_PX = 30

/** Equilateral triangle height for a given base (bus width). */
export function equilateralHeightPx(basePx = BUS_BODY_WIDTH_PX) {
  const base = Number(basePx)
  if (!Number.isFinite(base) || base <= 0) return 0
  return (Math.sqrt(3) / 2) * base
}

/** Single CSS rotation for the composite marker (0° = north). */
export function busMarkerRotationDeg(heading, { face = true } = {}) {
  if (!face || !Number.isFinite(Number(heading))) return 0
  return Number(heading)
}

/** Body fill from service category (matches category icon sheet accents). */
export function busMarkerFill(category) {
  const key = String(category || '')
    .trim()
    .toUpperCase()
  if (/\bE[\s-]*METRO[\s-]*(AC|A\/C)\b/.test(key) || (/\bAC\b/.test(key) && key.includes('E'))) {
    return '#16a34a'
  }
  if (/\bE[\s-]*METRO[\s-]*EXPRESS\b/.test(key)) return '#2563eb'
  if (/\bE[\s-]*CITY[\s-]*ORDINARY\b/.test(key)) return '#22c55e'
  if (/\bPUSHPAK\b/.test(key)) return '#16a34a'
  if (/\bDELUXE\b/.test(key)) return '#22d3ee'
  if (/\bEXPRESS\b/.test(key) || /\bMETRO\b/.test(key)) return '#2563eb'
  if (/\bORDINARY\b/.test(key) || /\bCITY\b/.test(key)) return '#ef4444'
  if (/\bAC\b/.test(key) || /\bA\/C\b/.test(key)) return '#16a34a'
  return '#060496'
}
