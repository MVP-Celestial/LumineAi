import React, { useEffect, useRef, useState } from 'react'
import { formatTime } from '../hooks/useSkyClock'

/**
 * The time of the light-mode sky, bottom right. Opens to a slider from sunrise to
 * sunset and the switch that makes the sky follow the real time.
 * `clock` comes from useSkyClock().
 */
export default function SkyClock({ clock, shown }) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef(null)
  const { sunrise, sunset, tracking, minutes, night } = clock

  useEffect(() => {
    if (!open) return
    const onDown = (e) => { if (!rootRef.current?.contains(e.target)) setOpen(false) }
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])
  useEffect(() => { if (!shown) setOpen(false) }, [shown])

  const at = night ? sunset : Math.round(minutes) // where the sky is, which at night is sunset
  const note = !tracking ? 'Time you picked' : night ? 'Sky stays at sunset' : `Sunset at ${formatTime(sunset)}`

  return (
    <div ref={rootRef} inert={!shown} className={`sky-clock ${shown ? 'opacity-100' : 'opacity-0'}`}>
      {open && (
        <div id="sky-clock-panel" className="sky-clock-panel">
          <label className="flex cursor-pointer items-center justify-between gap-4 text-[14px] font-medium">
            Follow the time of day
            <input type="checkbox" role="switch" className="sky-switch" checked={tracking} onChange={(e) => clock.setTracking(e.target.checked)} />
          </label>
          <input
            type="range"
            className="sky-range"
            aria-label="Time of day in the sky"
            aria-valuetext={formatTime(at)}
            min={sunrise}
            max={sunset}
            step={1}
            value={at}
            onChange={(e) => clock.setMinutes(Number(e.target.value))}
          />
          <div className="flex justify-between text-[12px] text-[#55616e]">
            <span>Sunrise {formatTime(sunrise)}</span>
            <span>Sunset {formatTime(sunset)}</span>
          </div>
        </div>
      )}
      <button
        type="button"
        aria-expanded={open}
        aria-controls={open ? 'sky-clock-panel' : undefined}
        onClick={() => setOpen((v) => !v)}
        className="sky-clock-face"
      >
        <span className="sr-only">Sky time: </span>
        <time>{formatTime(minutes)}</time>
        <span className="sr-only">. {note}</span>
      </button>
    </div>
  )
}
