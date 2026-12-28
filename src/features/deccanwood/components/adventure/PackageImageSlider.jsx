import { useEffect, useRef, useState } from 'react'

const AUTO_MS = 3000

/**
 * Auto-rotating package image strip with bottom dots (no arrows).
 */
export function PackageImageSlider({
  images = [],
  alt = '',
  onSelect,
  onIndexChange,
  showDots = true,
  className = '',
}) {
  const slides = (Array.isArray(images) ? images : []).filter(Boolean)
  const [index, setIndex] = useState(0)
  const onIndexChangeRef = useRef(onIndexChange)
  onIndexChangeRef.current = onIndexChange

  useEffect(() => {
    setIndex(0)
  }, [images])

  useEffect(() => {
    if (slides.length <= 1) return undefined
    const timer = window.setInterval(() => {
      setIndex((current) => (current + 1) % slides.length)
    }, AUTO_MS)
    return () => window.clearInterval(timer)
  }, [slides.length])

  const safeIndex = slides.length ? index % slides.length : 0

  useEffect(() => {
    if (!slides.length) {
      onIndexChangeRef.current?.(0, 0)
      return
    }
    onIndexChangeRef.current?.(safeIndex, slides.length)
  }, [safeIndex, slides.length])

  if (!slides.length) {
    return (
      <div
        className={`dw-adv-slider dw-adv-slider--empty${className ? ` ${className}` : ''}`}
        aria-hidden="true"
      />
    )
  }

  const media = (
    <img
      className="dw-adv-card__image"
      src={slides[safeIndex]}
      alt=""
      draggable={false}
    />
  )

  return (
    <div className={`dw-adv-slider${className ? ` ${className}` : ''}`}>
      {onSelect ? (
        <button
          type="button"
          className="dw-adv-card__image-btn"
          onClick={onSelect}
          aria-label={alt || 'Select package'}
        >
          {media}
        </button>
      ) : (
        <div className="dw-adv-card__image-btn" aria-hidden={alt ? undefined : true}>
          {media}
        </div>
      )}

      {showDots && slides.length > 1 ? (
        <div className="dw-adv-slider__dots" role="tablist" aria-label="Package images">
          {slides.map((src, i) => (
            <button
              key={`${src}-${i}`}
              type="button"
              role="tab"
              aria-selected={i === safeIndex}
              aria-label={`Image ${i + 1}`}
              className={`dw-adv-slider__dot${i === safeIndex ? ' is-active' : ''}`}
              onClick={(event) => {
                event.stopPropagation()
                setIndex(i)
              }}
            />
          ))}
        </div>
      ) : null}
    </div>
  )
}
