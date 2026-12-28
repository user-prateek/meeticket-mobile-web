/**
 * Native Deccanwood login / registration.
 * Copy into the MeeTicket React Native app and restyle with existing UI.
 * On success, open DeccanwoodWebViewScreen with the generated URL.
 *
 * The production React Native repo is not in this workspace, so this screen
 * uses React Native primitives and the local API helpers.
 */

import React, { useState } from 'react'
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
} from 'react-native'
import {
  loginAndBuildWebViewUrl,
  registerAndBuildWebViewUrl,
  sendRegisterOtp,
} from './deccanwoodSession'

function digits(value) {
  return String(value || '').replace(/\D/g, '')
}

export function DeccanwoodAuthScreen({ navigation, versionName, origin }) {
  const [mode, setMode] = useState('login')
  const [mobile, setMobile] = useState('')
  const [pin, setPin] = useState('')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [confirmPin, setConfirmPin] = useState('')
  const [otp, setOtp] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')

  function openWebView(session) {
    navigation.replace('DeccanwoodWebView', {
      url: session.url,
      versionName,
    })
  }

  async function onLogin() {
    setBusy(true)
    setError('')
    try {
      const session = await loginAndBuildWebViewUrl({
        mobileNumber: mobile,
        pinNumber: pin,
        versionName,
        origin,
      })
      openWebView(session)
    } catch (err) {
      if (err?.unregistered) {
        setMode('register')
        setError('')
        setInfo('This mobile is not registered. Create an account to continue.')
      } else {
        setError(err?.message || 'Login failed')
      }
    } finally {
      setBusy(false)
    }
  }

  async function onSendOtp() {
    setBusy(true)
    setError('')
    try {
      const result = await sendRegisterOtp(mobile)
      setInfo(result.message || 'OTP sent')
      setMode('otp')
    } catch (err) {
      setError(err?.message || 'Could not send OTP')
    } finally {
      setBusy(false)
    }
  }

  async function onRegister() {
    setBusy(true)
    setError('')
    try {
      const session = await registerAndBuildWebViewUrl({
        mobileNumber: mobile,
        firstName,
        lastName,
        pinNumber: pin,
        confirmPin,
        otp,
        versionName,
        origin,
      })
      openWebView(session)
    } catch (err) {
      setError(err?.message || 'Registration failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={styles.body}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Text style={styles.title}>
          {mode === 'login' ? 'Forest Safari login' : 'Create Forest Safari account'}
        </Text>

        <TextInput
          style={styles.input}
          keyboardType="number-pad"
          maxLength={10}
          placeholder="Mobile number"
          value={mobile}
          onChangeText={(value) => setMobile(digits(value).slice(0, 10))}
        />

        {mode !== 'login' ? (
          <>
            <TextInput
              style={styles.input}
              placeholder="First name"
              value={firstName}
              onChangeText={setFirstName}
            />
            <TextInput
              style={styles.input}
              placeholder="Last name"
              value={lastName}
              onChangeText={setLastName}
            />
          </>
        ) : null}

        <TextInput
          style={styles.input}
          keyboardType="number-pad"
          maxLength={4}
          placeholder="4-digit PIN"
          secureTextEntry
          value={pin}
          onChangeText={(value) => setPin(digits(value).slice(0, 4))}
        />

        {mode !== 'login' ? (
          <TextInput
            style={styles.input}
            keyboardType="number-pad"
            maxLength={4}
            placeholder="Confirm PIN"
            secureTextEntry
            value={confirmPin}
            onChangeText={(value) => setConfirmPin(digits(value).slice(0, 4))}
          />
        ) : null}

        {mode === 'otp' ? (
          <TextInput
            style={styles.input}
            keyboardType="number-pad"
            maxLength={6}
            placeholder="OTP"
            value={otp}
            onChangeText={(value) => setOtp(digits(value).slice(0, 6))}
          />
        ) : null}

        {info ? <Text style={styles.info}>{info}</Text> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}

        <Pressable
          style={styles.button}
          disabled={busy}
          onPress={mode === 'login' ? onLogin : mode === 'register' ? onSendOtp : onRegister}
        >
          {busy ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>
              {mode === 'login' ? 'Login' : mode === 'register' ? 'Send OTP' : 'Verify and continue'}
            </Text>
          )}
        </Pressable>

        {mode === 'login' ? (
          <Pressable onPress={() => setMode('register')}>
            <Text style={styles.link}>Create an account</Text>
          </Pressable>
        ) : (
          <Pressable onPress={() => setMode('login')}>
            <Text style={styles.link}>Back to login</Text>
          </Pressable>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f5f6f8' },
  body: { flex: 1, padding: 16, gap: 12 },
  title: { fontSize: 20, fontWeight: '700', marginBottom: 8 },
  input: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 12,
    backgroundColor: '#fff',
    paddingHorizontal: 14,
  },
  button: {
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: '#060496',
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { color: '#fff', fontWeight: '700' },
  link: { textAlign: 'center', color: '#c2410c', fontWeight: '700', padding: 8 },
  error: { color: '#b91c1c', fontWeight: '600' },
  info: { color: '#047857', fontWeight: '600' },
})
