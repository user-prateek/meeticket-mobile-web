import { useEffect, useRef, useState } from 'react'
import './PassSelfieCamera.css'

function stopStream(stream) {
  stream?.getTracks?.().forEach((track) => track.stop())
}

/**
 * In-page selfie capture. Android WebView often ignores input capture and
 * only opens the gallery; getUserMedia uses the camera when the host grants it.
 */
export function PassSelfieCamera({ open, onCapture, onCancel, onUnavailable }) {
  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return undefined
    let cancelled = false
    const video = videoRef.current

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        onUnavailable?.('Camera is not available in this browser.')
        return
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: 'user' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
        })
        if (cancelled) {
          stopStream(stream)
          return
        }
        streamRef.current = stream
        if (video) {
          video.srcObject = stream
          await video.play().catch(() => {})
        }
        setReady(true)
      } catch (err) {
        const denied = err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError'
        onUnavailable?.(
          denied
            ? 'Camera permission is blocked. Allow camera access for MeeTicket, or use Upload.'
            : 'Could not open the camera. Use Upload to pick a photo.',
        )
      }
    }

    start()
    return () => {
      cancelled = true
      stopStream(streamRef.current)
      streamRef.current = null
      if (video) video.srcObject = null
      setReady(false)
      setError('')
    }
  }, [open, onUnavailable])

  async function takePhoto() {
    const video = videoRef.current
    if (!video || !ready || busy) return
    const width = video.videoWidth
    const height = video.videoHeight
    if (!width || !height) return
    setBusy(true)
    try {
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('Could not capture this photo.')
      ctx.drawImage(video, 0, 0, width, height)
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9))
      if (!blob) throw new Error('Could not capture this photo.')
      const file = new File([blob], `selfie-${Date.now()}.jpg`, {
        type: 'image/jpeg',
        lastModified: Date.now(),
      })
      onCapture?.(file)
    } catch (err) {
      setError(err?.message || 'Could not capture this photo.')
    } finally {
      setBusy(false)
    }
  }

  if (!open) return null

  return (
    <div className="bp-selfie" role="dialog" aria-modal="true" aria-label="Take selfie">
      <div className="bp-selfie__panel">
        <p className="bp-selfie__title">Take a selfie</p>
        <div className="bp-selfie__stage">
          <video
            ref={videoRef}
            className="bp-selfie__video"
            playsInline
            muted
            autoPlay
          />
          {!ready ? <p className="bp-selfie__wait">Opening camera…</p> : null}
        </div>
        {error ? <p className="bp-selfie__error">{error}</p> : null}
        <div className="bp-selfie__actions">
          <button type="button" className="bp-selfie__btn bp-selfie__btn--ghost" onClick={onCancel}>
            Cancel
          </button>
          <button
            type="button"
            className="bp-selfie__btn"
            disabled={!ready || busy}
            onClick={takePhoto}
          >
            {busy ? 'Saving…' : 'Use photo'}
          </button>
        </div>
      </div>
    </div>
  )
}
