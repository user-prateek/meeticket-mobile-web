import { ordersApiKey, urls } from './config'
import { PostRequest } from './client'

/**
 * Guest (non-logged-in) exhibition booking — mobile OTP.
 *   POST /api/exhibition/otp/send   { mobile }                     → { otp_request_id, expires_in, resend_after }
 *   POST /api/exhibition/otp/verify { otp_request_id, mobile, otp } → { guest_token, expires_in }
 * The guest token then authorises POST /orders and …/pg/initiate for that mobile.
 * Never log or persist the OTP or the guest token.
 */

export const EXHIBITION_OTP_LENGTH = 6

/** Fallback resend wait when the API does not return `resend_after`. */
export const EXHIBITION_OTP_RESEND_SECONDS = 60

function apiKeyHeaders() {
  if (!ordersApiKey) throw new Error('Missing VITE_ORDERS_API_KEY')
  return { 'X-API-Key': ordersApiKey }
}

function toSeconds(value, fallback = 0) {
  const n = Number(value)
  return Number.isFinite(n) && n > 0 ? n : fallback
}

/**
 * Exhibition API errors are `{ error: true, message, attempts_left?, retry_after? }`.
 * Re-throw with the server `message` and the extra fields the UI needs.
 */
export function toExhibitionApiError(err, overrides = {}) {
  if (err?.name === 'AbortError') return err
  const body = err?.body && typeof err.body === 'object' ? err.body : {}
  const status = Number(err?.status) || 0
  const message =
    overrides[status] ||
    (typeof body.message === 'string' && body.message.trim()) ||
    err?.message ||
    'Request failed'
  const out = new Error(message)
  out.status = status
  out.body = body
  if (body.attempts_left != null) out.attemptsLeft = Number(body.attempts_left)
  const retryAfter = body.retry_after ?? body.retryAfter
  if (retryAfter != null) out.retryAfter = toSeconds(retryAfter)
  return out
}

/**
 * Send (or resend) an OTP. Each send replaces the previous OTP on the server.
 * @returns {Promise<{ otpRequestId: string, expiresIn: number, resendAfter: number }>}
 */
export async function sendExhibitionOtp(mobile, { challengeToken, signal } = {}) {
  if (!urls.exhibitionOtpSend) throw new Error('Exhibition API is not configured')
  const body = { mobile: String(mobile || '').trim() }
  if (challengeToken) body.challenge_token = challengeToken

  let data
  try {
    data = await PostRequest(urls.exhibitionOtpSend, body, {
      signal,
      headers: apiKeyHeaders(),
    })
  } catch (err) {
    throw toExhibitionApiError(err, {
      403: 'Security check failed. Please try again.',
      502: 'Could not send the SMS. Please try again shortly.',
      503: 'OTP service is busy. Please try again shortly.',
    })
  }

  const otpRequestId = String(data?.otp_request_id || '').trim()
  if (!otpRequestId) throw new Error('Could not send OTP. Please try again.')
  return {
    otpRequestId,
    expiresIn: toSeconds(data?.expires_in, 900),
    resendAfter: toSeconds(data?.resend_after, EXHIBITION_OTP_RESEND_SECONDS),
  }
}

/**
 * Verify the OTP. Resolves only when the server confirms and issues a guest token.
 * @returns {Promise<{ guestToken: string, expiresAt: number }>}
 */
export async function verifyExhibitionOtp({ mobile, otp, otpRequestId }, { signal } = {}) {
  if (!urls.exhibitionOtpVerify) throw new Error('Exhibition API is not configured')
  if (!otpRequestId) throw new Error('Please request a new OTP.')

  let data
  try {
    data = await PostRequest(
      urls.exhibitionOtpVerify,
      {
        otp_request_id: otpRequestId,
        mobile: String(mobile || '').trim(),
        otp: String(otp || ''),
      },
      { signal, headers: apiKeyHeaders() },
    )
  } catch (err) {
    const out = toExhibitionApiError(err, {
      410: 'This OTP is no longer valid. Please request a new OTP.',
    })
    if (out.status === 401 && Number.isFinite(out.attemptsLeft)) {
      out.message =
        out.attemptsLeft > 0
          ? `Incorrect OTP. ${out.attemptsLeft} attempt${out.attemptsLeft === 1 ? '' : 's'} left.`
          : 'Incorrect OTP. Please request a new OTP.'
    }
    throw out
  }

  const guestToken = String(data?.guest_token || '').trim()
  if (!guestToken) throw new Error('Verification failed. Please try again.')
  return {
    guestToken,
    expiresAt: Date.now() + toSeconds(data?.expires_in, 1800) * 1000,
  }
}
