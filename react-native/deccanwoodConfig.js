/**
 * Deccanwood native integration config.
 *
 * Copy this folder into the MeeTicket React Native app and point these values
 * at the app's existing environment configuration. Do not hardcode user data.
 *
 * Verified hosts:
 * - API: https://meeticket.telangana.gov.in/deccanwood/api
 * - Local web module: http://localhost:5173
 * - Live /journey mobile-web host: https://mmtsjp.iamgds.com
 *
 * https://meeticket.telangana.gov.in/deccanwood-view currently serves the main
 * Mee Ticket SPA, not this Forest Safari module. Confirm the deployed origin
 * before shipping.
 */

export const DECCANWOOD_API_BASE_URL = String(
  process.env.DECCANWOOD_API_BASE_URL ||
    'https://meeticket.telangana.gov.in/deccanwood/api',
).replace(/\/$/, '')

export const DECCANWOOD_WEB_ORIGIN = String(
  process.env.DECCANWOOD_WEB_ORIGIN ||
    (__DEV__ ? 'http://localhost:5173' : 'https://mmtsjp.iamgds.com'),
).replace(/\/$/, '')
