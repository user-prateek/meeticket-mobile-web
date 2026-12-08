import {
  EXHIBITION,
  bookingTicketCount,
  formatExhibitionValidDate,
  ticketsLabel,
} from '../../api/exhibition'

const NAVY = '#13129c'
const LAV = '#f3f2fe'
const SCALE = 3
const MARGIN = 12
const CARD_W = 336
const PAD_X = 16

const SCAN_ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M3 8V5.5A2.5 2.5 0 0 1 5.5 3H8M16 3h2.5A2.5 2.5 0 0 1 21 5.5V8M21 16v2.5a2.5 2.5 0 0 1-2.5 2.5H16M8 21H5.5A2.5 2.5 0 0 1 3 18.5V16" stroke="#ff6111" stroke-width="2" stroke-linecap="round"/><rect x="7" y="7" width="4" height="4" rx=".6" stroke="#ff6111" stroke-width="1.7"/><rect x="13" y="7" width="4" height="4" rx=".6" stroke="#ff6111" stroke-width="1.7"/><rect x="7" y="13" width="4" height="4" rx=".6" stroke="#ff6111" stroke-width="1.7"/><path d="M13 13h2v2h-2zM15 15h2v2h-2z" fill="#ff6111"/></svg>`

const PIN_ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M12 21s7-5.2 7-11a7 7 0 1 0-14 0c0 5.8 7 11 7 11z" stroke="#13129c" stroke-width="1.8"/><circle cx="12" cy="10" r="2.4" stroke="#13129c" stroke-width="1.8"/></svg>`

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Could not render ticket image'))
    img.src = src
  })
}

function svgToDataUrl(svg) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

/** Serialize the on-screen react-qr-code <svg> at a fixed pixel size. */
function qrSvgMarkup(svgEl, size) {
  const clone = svgEl.cloneNode(true)
  clone.removeAttribute('style')
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  clone.setAttribute('width', String(size))
  clone.setAttribute('height', String(size))
  return new XMLSerializer().serializeToString(clone)
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
}

async function ensureFonts() {
  if (!document.fonts?.load) return
  try {
    await Promise.all([
      document.fonts.load('600 14px Inter'),
      document.fonts.load('600 13px Inter'),
      document.fonts.load('500 12px Inter'),
      document.fonts.load('400 12px Inter'),
    ])
  } catch {
    /* fall back to system font */
  }
}

/**
 * Draw the entry-pass card (lavender + dashed navy border).
 * Includes QR, gate chip, “Valid for DD-MM-YYYY”, venue — no Map Direction.
 */
export async function renderExhibitionTicketCanvas({ booking, qrSvgEl, valid = true }) {
  await ensureFonts()

  const validFor = formatExhibitionValidDate(booking?.booked_at || booking?.bookedAt)
  const cardH = validFor ? 470 : 440
  const W = CARD_W + MARGIN * 2
  const H = cardH + MARGIN * 2
  const canvas = document.createElement('canvas')
  canvas.width = W * SCALE
  canvas.height = H * SCALE
  const ctx = canvas.getContext('2d')
  ctx.scale(SCALE, SCALE)
  ctx.textBaseline = 'middle'

  // page
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, W, H)

  // card — lavender fill + dashed navy border
  const cx = MARGIN
  const cy = MARGIN
  rr(ctx, cx, cy, CARD_W, cardH, 12)
  ctx.fillStyle = LAV
  ctx.fill()
  ctx.save()
  ctx.setLineDash([2, 2])
  ctx.lineWidth = 1
  ctx.strokeStyle = NAVY
  rr(ctx, cx + 0.5, cy + 0.5, CARD_W - 1, cardH - 1, 11.5)
  ctx.stroke()
  ctx.restore()

  const left = cx + PAD_X
  const right = cx + CARD_W - PAD_X
  const rowTop = cy + 12

  // title + sub
  ctx.textAlign = 'left'
  ctx.fillStyle = '#1a1a1a'
  ctx.font = '600 14px Inter, system-ui, sans-serif'
  ctx.fillText('Your Entry QR Code', left, rowTop + 10)
  ctx.fillStyle = '#444'
  ctx.font = '400 12px Inter, system-ui, sans-serif'
  ctx.fillText(
    `${EXHIBITION.area} · ${ticketsLabel(bookingTicketCount(booking))}`,
    left,
    rowTop + 30,
  )

  // VALID pill
  const pillW = 70
  const pillH = 34
  const pillX = right - pillW
  const pillY = rowTop + 19 - pillH / 2
  const accent = valid ? '#1eb24b' : '#d32f2f'
  rr(ctx, pillX + 0.5, pillY + 0.5, pillW - 1, pillH - 1, 16.5)
  ctx.fillStyle = '#fff'
  ctx.fill()
  ctx.lineWidth = 1
  ctx.strokeStyle = valid ? '#23b34f' : '#d32f2f'
  ctx.stroke()
  ctx.fillStyle = accent
  ctx.textAlign = 'center'
  ctx.font = '600 12px Inter, system-ui, sans-serif'
  ctx.fillText(valid ? 'VALID' : 'INVALID', pillX + pillW / 2, pillY + pillH / 2 + 0.5)

  // divider
  const divY = rowTop + 50
  ctx.fillStyle = '#cfced8'
  ctx.fillRect(left, divY, right - left, 1)

  // QR tile
  const tile = 204
  const tileX = cx + (CARD_W - tile) / 2
  const tileY = divY + 17
  rr(ctx, tileX + 0.5, tileY + 0.5, tile - 1, tile - 1, 11.5)
  ctx.fillStyle = '#fff'
  ctx.fill()
  ctx.strokeStyle = '#ccc'
  ctx.stroke()
  if (qrSvgEl) {
    const qrImg = await loadImage(svgToDataUrl(qrSvgMarkup(qrSvgEl, 180)))
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(qrImg, tileX + 12, tileY + 12, 180, 180)
    ctx.imageSmoothingEnabled = true
  }

  // chip
  const chipText = 'Show this QR code at the entry gate'
  ctx.font = '500 12px Inter, system-ui, sans-serif'
  const textW = ctx.measureText(chipText).width
  const chipW = 14 + 20 + 2 + textW + 13
  const chipH = 36
  const chipX = cx + (CARD_W - chipW) / 2
  const chipY = tileY + tile + 16
  rr(ctx, chipX, chipY, chipW, chipH, 8)
  ctx.fillStyle = '#fff'
  ctx.fill()
  const icon = await loadImage(svgToDataUrl(SCAN_ICON_SVG))
  ctx.drawImage(icon, chipX + 14, chipY + 8, 20, 20)
  ctx.fillStyle = '#1a1a1a'
  ctx.textAlign = 'left'
  ctx.fillText(chipText, chipX + 14 + 20 + 2, chipY + chipH / 2 + 0.5)

  let cursorY = chipY + chipH

  // Valid for DD-MM-YYYY
  if (validFor) {
    cursorY += 20
    ctx.textAlign = 'center'
    ctx.fillStyle = NAVY
    ctx.font = '600 13px Inter, system-ui, sans-serif'
    ctx.fillText(`Valid for ${validFor}`, cx + CARD_W / 2, cursorY)
    cursorY += 6
  }

  // lower divider + venue (no Map Direction)
  cursorY += 16
  ctx.fillStyle = '#cfced8'
  ctx.fillRect(left, cursorY, right - left, 1)
  cursorY += 14

  const pin = await loadImage(svgToDataUrl(PIN_ICON_SVG))
  ctx.drawImage(pin, left, cursorY, 18, 18)
  ctx.textAlign = 'left'
  ctx.fillStyle = '#1a1a1a'
  ctx.font = '600 14px Inter, system-ui, sans-serif'
  ctx.fillText(EXHIBITION.venue, left + 24, cursorY + 9)
  ctx.fillStyle = '#444'
  ctx.font = '400 12px Inter, system-ui, sans-serif'
  ctx.fillText(EXHIBITION.address, left + 24, cursorY + 28)

  return canvas
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Could not create image'))),
      type,
      quality,
    )
  })
}

/** Save the ticket card as PNG (lavender + dashed border; no Map Direction). */
export async function downloadExhibitionTicket({ booking, qrSvgEl, valid }) {
  const canvas = await renderExhibitionTicketCanvas({ booking, qrSvgEl, valid })
  const blob = await canvasToBlob(canvas, 'image/png')
  const fileName = `exhibition-ticket-${booking.bookingId || booking.orderId || 'pass'}.png`

  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '')
  if (isMobile && typeof File !== 'undefined' && navigator.canShare && navigator.share) {
    const file = new File([blob], fileName, { type: 'image/png' })
    if (navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: 'Exhibition Entry Pass' })
        return
      } catch (err) {
        if (err?.name === 'AbortError') return
        /* fall through to direct download */
      }
    }
  }

  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}
