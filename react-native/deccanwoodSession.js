/**
 * Native login/registration orchestration.
 * After ValidateRegisterOTP the backend returns userId only, so this always
 * calls AmrabadLogin before GetDecodedToken and URL generation.
 */

import { Platform } from 'react-native'
import {
  amrabadLogin,
  getDecodedToken,
  identityFromDecodedToken,
  registerOtp,
  validateRegisterOtp,
} from './deccanwoodAuthApi'
import { buildDeccanwoodWebViewUrl } from './deccanwoodWebViewUrl'

function digits(value) {
  return String(value || '').replace(/\D/g, '')
}

async function sessionFromToken(token, { versionName, origin } = {}) {
  const profile = await getDecodedToken(token)
  const identity = identityFromDecodedToken(profile)
  if (!identity.userId) {
    throw new Error('Could not identify the Deccanwood user')
  }
  const url = buildDeccanwoodWebViewUrl({
    origin,
    userId: identity.userId,
    mobile: identity.mobile,
    name: identity.name,
    email: identity.email,
    src: Platform.OS === 'ios' ? 'ios' : 'android',
    versionName,
    deccanAuth: token,
  })
  return { token, profile, identity, url }
}

export async function loginAndBuildWebViewUrl({
  mobileNumber,
  pinNumber,
  versionName,
  origin,
} = {}) {
  const mobile = digits(mobileNumber).slice(-10)
  const pin = digits(pinNumber).slice(0, 4)
  if (mobile.length !== 10) throw new Error('Enter a 10-digit mobile number')
  if (pin.length !== 4) throw new Error('Enter a 4-digit PIN')

  const login = await amrabadLogin({ mobileNumber: mobile, pinNumber: pin })
  if (login.unregistered) {
    const error = new Error(login.message || 'No User found')
    error.unregistered = true
    throw error
  }
  if (!login.ok || !login.token) {
    throw new Error(login.message || 'Login failed')
  }
  return sessionFromToken(login.token, { versionName, origin })
}

export async function sendRegisterOtp(mobileNumber) {
  const mobile = digits(mobileNumber).slice(-10)
  if (mobile.length !== 10) throw new Error('Enter a 10-digit mobile number')
  const result = await registerOtp(mobile)
  if (!result.ok) throw new Error(result.message || 'Could not send OTP')
  return result
}

export async function registerAndBuildWebViewUrl({
  mobileNumber,
  firstName,
  lastName,
  pinNumber,
  confirmPin,
  otp,
  versionName,
  origin,
} = {}) {
  const mobile = digits(mobileNumber).slice(-10)
  const pin = digits(pinNumber).slice(0, 4)
  const confirm = digits(confirmPin).slice(0, 4)
  if (mobile.length !== 10) throw new Error('Enter a 10-digit mobile number')
  if (pin.length !== 4 || confirm.length !== 4) throw new Error('Enter a 4-digit PIN')
  if (pin !== confirm) throw new Error('PINs must match')

  const registered = await validateRegisterOtp({
    mobileNumber: mobile,
    firstName,
    lastName,
    pinNumber: pin,
    confirmPin: confirm,
    otp,
  })
  if (!registered.ok) {
    throw new Error(registered.message || 'OTP could not be verified')
  }

  return loginAndBuildWebViewUrl({
    mobileNumber: mobile,
    pinNumber: pin,
    versionName,
    origin,
  })
}
