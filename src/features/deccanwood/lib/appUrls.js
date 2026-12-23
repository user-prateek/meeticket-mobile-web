/**
 * Forest Safari WebView URLs for the native app.
 *
 * Entry after native Deccanwood login/registration:
 *   {origin}/deccanwood-view?user_id=…&mobile=…&name=…&email=…
 *     &src=android|ios&versionName=1.2.3&deccanAuth=TOKEN
 *
 * user_id, mobile, name, and email are display hints only.
 * The web module authenticates with deccanAuth via GET /Authentication/GetDecodedToken
 * and then strips deccanAuth from the address bar.
 * Without deccanAuth the hub listing is public; Details requires a verified session.
 *
 * Deep links:
 *   {origin}/deccanwood-view/packages?parkId=1
 *   {origin}/deccanwood-view/package/:destinationId
 *   {origin}/deccanwood-view/calendar
 *   {origin}/deccanwood-view/contact
 *   {origin}/deccanwood-view/payment
 *   {origin}/deccanwood-view/success?orderId=ORDER123
 *
 * Native exit: /gotohome
 * Local Vite: http://localhost:5173/deccanwood-view
 *
 * Production mobile-web host currently used by /journey:
 *   https://mmtsjp.iamgds.com/deccanwood-view
 * https://meeticket.telangana.gov.in/deccanwood-view currently serves the main
 * Mee Ticket SPA, not this module.
 */

export const FOREST_SAFARI_PATHS = {
  hub: '/deccanwood-view',
  packages: '/deccanwood-view/packages',
  calendar: '/deccanwood-view/calendar',
  packageDetail: '/deccanwood-view/package/:destinationId',
  contact: '/deccanwood-view/contact',
  payment: '/deccanwood-view/payment',
  success: '/deccanwood-view/success',
}

export function forestPackagesUrl(parkId = '1') {
  return `${FOREST_SAFARI_PATHS.packages}?parkId=${encodeURIComponent(parkId)}`
}

export function forestPackageDetailUrl(destinationId) {
  return `/deccanwood-view/package/${encodeURIComponent(destinationId)}`
}

export function forestSuccessUrl(orderId) {
  return `${FOREST_SAFARI_PATHS.success}?orderId=${encodeURIComponent(orderId)}`
}
