import React, { useId, useMemo } from 'react'

/**
 * Intraday line chart: price line + soft area fill + dotted previous-close line.
 * Green when the price is above the previous close, red when below.
 */
export default function Sparkline({ points = [], previousClose, height = 64, className = '' }) {
  const gid = useId().replace(/:/g, '')
  const W = 300 // viewBox width; the SVG stretches to its container

  const geo = useMemo(() => {
    if (points.length < 2) return null
    const xs = points.map((p) => p[0])
    const ys = points.map((p) => p[1])
    if (previousClose != null) ys.push(previousClose)
    const [x0, x1] = [Math.min(...xs), Math.max(...xs)]
    let [y0, y1] = [Math.min(...ys), Math.max(...ys)]
    const pad = (y1 - y0) * 0.12 || 1
    y0 -= pad; y1 += pad
    const sx = (x) => ((x - x0) / (x1 - x0 || 1)) * W
    const sy = (y) => height - ((y - y0) / (y1 - y0)) * height
    const line = points.map(([x, y], i) => `${i ? 'L' : 'M'}${sx(x).toFixed(1)},${sy(y).toFixed(1)}`).join('')
    return {
      line,
      area: `${line}L${W},${height}L0,${height}Z`,
      base: previousClose != null ? sy(previousClose) : null,
      up: points.at(-1)[1] >= (previousClose ?? points[0][1]),
    }
  }, [points, previousClose, height])

  if (!geo) return <div style={{ height }} className={className} />

  const color = geo.up ? '#22C55E' : '#EF4444'
  return (
    <svg viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="none" className={`block w-full ${className}`} style={{ height }} aria-hidden="true">
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.22" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={geo.area} fill={`url(#${gid})`} />
      {geo.base != null && (
        <line x1="0" x2={W} y1={geo.base} y2={geo.base} stroke="currentColor" strokeOpacity="0.35" strokeDasharray="2 3" vectorEffect="non-scaling-stroke" />
      )}
      <path d={geo.line} fill="none" stroke={color} strokeWidth="1.6" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  )
}
