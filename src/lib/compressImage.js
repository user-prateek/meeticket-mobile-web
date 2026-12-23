const DEFAULT_MAX_BYTES = 2 * 1024 * 1024
const MAX_EDGE = 1600

function isPdfFile(file) {
  const type = String(file?.type || '').toLowerCase()
  const name = String(file?.name || '')
  return type === 'application/pdf' || /\.pdf$/i.test(name)
}

function isImageFile(file) {
  const type = String(file?.type || '').toLowerCase()
  const name = String(file?.name || '')
  return type.startsWith('image/') || /\.(jpe?g|png|webp|gif|heic|heif|bmp)$/i.test(name)
}

function isHeicFile(file) {
  const type = String(file?.type || '').toLowerCase()
  const name = String(file?.name || '')
  return /heic|heif/.test(type) || /\.(heic|heif)$/i.test(name)
}

function loadImageFromFile(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Could not read this photo. Try a JPG or PNG image.'))
    }
    img.src = url
  })
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), type, quality)
  })
}

function jpegFileFromBlob(blob, originalName) {
  const base = String(originalName || 'photo').replace(/\.[^.]+$/, '') || 'photo'
  return new File([blob], `${base}.jpg`, {
    type: 'image/jpeg',
    lastModified: Date.now(),
  })
}

/**
 * Keep PDFs as-is when under the limit. Compress photos over `maxBytes`
 * (and HEIC/HEIF) to JPEG. Throws if the file cannot be brought under the limit.
 */
export async function preparePassPhoto(file, maxBytes = DEFAULT_MAX_BYTES) {
  if (!file) throw new Error('No photo selected')

  if (isPdfFile(file)) {
    if (file.size > maxBytes) {
      throw new Error('PDF must be 2 MB or smaller. Please choose a smaller file.')
    }
    return file
  }

  if (!isImageFile(file)) {
    throw new Error('Please upload a JPG, PNG, or PDF photo.')
  }

  if (file.size <= maxBytes && !isHeicFile(file)) {
    return file
  }

  const img = await loadImageFromFile(file)
  let width = img.naturalWidth || img.width
  let height = img.naturalHeight || img.height
  if (!width || !height) {
    throw new Error('Could not read this photo. Try a JPG or PNG image.')
  }

  const scale = Math.min(1, MAX_EDGE / Math.max(width, height))
  width = Math.max(1, Math.round(width * scale))
  height = Math.max(1, Math.round(height * scale))

  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Could not compress this photo.')

  const qualities = [0.82, 0.72, 0.62, 0.52, 0.42]
  for (let attempt = 0; attempt < 6; attempt += 1) {
    canvas.width = width
    canvas.height = height
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, width, height)
    ctx.drawImage(img, 0, 0, width, height)

    for (const quality of qualities) {
      const blob = await canvasToBlob(canvas, 'image/jpeg', quality)
      if (blob && blob.size <= maxBytes) {
        return jpegFileFromBlob(blob, file.name)
      }
    }

    width = Math.max(1, Math.round(width * 0.75))
    height = Math.max(1, Math.round(height * 0.75))
  }

  throw new Error('Photo is still larger than 2 MB after compression. Please choose a smaller photo.')
}
