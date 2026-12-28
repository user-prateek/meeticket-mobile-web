/**
 * Open the Forest Safari WebView with a URL created after native authentication.
 * Reuse the app's existing /journey WebView component if it already handles
 * /gotohome and MeeTicketBridge. Do not change /journey itself.
 *
 * Never log route.params.url — it contains deccanAuth.
 */

import React, { useRef } from 'react'
import { BackHandler, SafeAreaView } from 'react-native'
import { WebView } from 'react-native-webview'
import { useFocusEffect } from '@react-navigation/native'

export function DeccanwoodWebViewScreen({ navigation, route }) {
  const webRef = useRef(null)
  const url = route?.params?.url

  useFocusEffect(
    React.useCallback(() => {
      const onBack = () => {
        if (webRef.current) {
          webRef.current.goBack()
          return true
        }
        return false
      }
      const sub = BackHandler.addEventListener('hardwareBackPress', onBack)
      return () => sub.remove()
    }, []),
  )

  function onMessage(event) {
    let data
    try {
      data = JSON.parse(event?.nativeEvent?.data || '{}')
    } catch {
      return
    }
    if (data?.type === 'SESSION_EXPIRED') {
      navigation.replace('DeccanwoodAuth')
      return
    }
    if (data?.type === 'CLOSE') {
      navigation.goBack()
    }
  }

  function onNavChange(navState) {
    const current = String(navState?.url || '')
    if (current.includes('/gotohome')) {
      navigation.goBack()
    }
  }

  if (!url) {
    navigation.replace('DeccanwoodAuth')
    return null
  }

  return (
    <SafeAreaView style={{ flex: 1 }}>
      <WebView
        ref={webRef}
        source={{ uri: url }}
        onMessage={onMessage}
        onNavigationStateChange={onNavChange}
        javaScriptEnabled
        domStorageEnabled
        startInLoadingState
      />
    </SafeAreaView>
  )
}
