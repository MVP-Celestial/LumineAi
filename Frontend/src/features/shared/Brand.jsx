import React from 'react'

/**
 * Lumine brand.
 *  - Mark: /site-logo.svg, a black hole: lensed light over a dark shadow,
 *    a thin tilted disk passing behind and in front of it.
 *  - Wordmark: "Lumine" in Inter semibold, slightly tightened.
 */
export function BrandMark({ size = 28, className = '' }) {
  return (
    <img
      src="/site-logo.svg"
      alt=""
      aria-hidden="true"
      width={size}
      height={size}
      className={`shrink-0 object-contain ${className}`}
      style={{ width: size, height: size }}
    />
  )
}

/** `size` is the font size in px. Original wordmark: Inter semibold. */
export function Wordmark({ size = 19, className = '' }) {
  return (
    <span
      className={`font-['Inter'] font-semibold leading-none tracking-[-0.02em] ${className}`}
      style={{ fontSize: size }}
    >
      Lumine
    </span>
  )
}

export function Brand({ size = 20, markSize, className = '' }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`} aria-label="Lumine" role="img">
      <BrandMark size={markSize ?? Math.round(size * 1.5)} />
      <Wordmark size={size} />
    </span>
  )
}
