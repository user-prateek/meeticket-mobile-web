import { useEffect, useState } from 'react'
import t24PassImg from '../../assets/bus-pass/t24-pass.png'
import ordinaryPassImg from '../../assets/bus-pass/ordinary-pass.png'
import metroExpressPassImg from '../../assets/bus-pass/metro-express-pass.png'
import metroDeluxePassImg from '../../assets/bus-pass/metro-deluxe-pass.png'
import greenMetroAcPassImg from '../../assets/bus-pass/green-metro-ac-pass.png'
import pushpakPassImg from '../../assets/bus-pass/pushpak-pass.png'

/** Local Figma exports used when API image hosts are down (e.g. T24 503). */
const LOCAL_BY_PASS_ID = {
  100: t24PassImg,
  '179-52': ordinaryPassImg,
  '179-15': metroExpressPassImg,
  '179-18': metroDeluxePassImg,
  '179-91': greenMetroAcPassImg,
  '179-50': pushpakPassImg,
}

const BROKEN_HOST_RE = /meeticketbuspassdevapi\.vmaxtechservices\.help/i

function resolveSrc(passId, image) {
  const local = LOCAL_BY_PASS_ID[String(passId || '')]
  const remote = String(image || '').trim()
  if (!remote) return local || ''
  if (BROKEN_HOST_RE.test(remote) && local) return local
  return remote
}

export function PassThumb({ passId, image, name, colorCode, className = 'bp-types__thumb' }) {
  const initial = resolveSrc(passId, image)
  const [src, setSrc] = useState(initial)
  const [failed, setFailed] = useState(!initial)
  const local = LOCAL_BY_PASS_ID[String(passId || '')]

  useEffect(() => {
    const next = resolveSrc(passId, image)
    setSrc(next)
    setFailed(!next)
  }, [passId, image])

  function onError() {
    if (local && src !== local) {
      setSrc(local)
      return
    }
    setFailed(true)
  }

  return (
    <div className={className} style={{ background: colorCode || '#0d0d0d' }}>
      {!failed && src ? (
        <img src={src} alt="" loading="lazy" onError={onError} />
      ) : (
        <span className="bp-types__thumb-fallback" aria-hidden="true">
          {String(name || '?').slice(0, 1)}
        </span>
      )}
    </div>
  )
}
