import { useEffect, useMemo, useState } from 'react'
import { setPreference, usePreferences } from '../../shared/preferences'
import { isEvening, saveBootSky, skyPhase, sunTimes } from '../utils/daylight'

const timeFmt = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })
/** minutes after midnight -> "5:42 PM", or "17:42" where that is the custom */
export const formatTime = (min) => timeFmt.format(new Date(2000, 0, 1, 0, Math.round(min)))

/**
 * The time the light-mode sky shows: the real one while tracking, or one the
 * person picked between sunrise and sunset.
 */
export function useSkyClock() {
  const { skyTime } = usePreferences() // 'live', or 0..1 of the way from sunrise to sunset
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    let timer
    const tick = () => {
      clearTimeout(timer)
      setNow(new Date())
      timer = setTimeout(tick, 60000 - (Date.now() % 60000) + 50) // on the minute
    }
    tick()
    // timers sleep in background tabs and while the computer does
    const onVisible = () => { if (!document.hidden) tick() }
    document.addEventListener('visibilitychange', onVisible)
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', onVisible) }
  }, [])

  const day = now.toDateString()
  const offset = now.getTimezoneOffset() // changes when travelling
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const sun = useMemo(() => sunTimes(new Date(day)), [day, offset])

  const tracking = skyTime === 'live'
  const real = now.getHours() * 60 + now.getMinutes()
  const minutes = tracking ? real : sun.sunrise + skyTime * (sun.sunset - sun.sunrise)
  const phase = skyPhase(minutes, sun)

  const fixed = tracking ? null : phase
  useEffect(() => {
    const timer = setTimeout(() => saveBootSky(sun, fixed), 400) // not at every step of a drag
    return () => clearTimeout(timer)
  }, [sun, fixed])

  return {
    ...sun,
    tracking,
    minutes,
    phase,
    evening: isEvening(phase),
    night: minutes >= sun.sunset || minutes < sun.sunrise, // the sky waits at sunset
    setTracking: (on) => setPreference('skyTime', on ? 'live' : toFraction(real, sun)),
    setMinutes: (min) => setPreference('skyTime', toFraction(min, sun)),
  }
}

const toFraction = (min, { sunrise, sunset }) =>
  // before sunrise the sky shown is still last evening's
  (min < sunrise ? 1 : Math.round(Math.min(1, (min - sunrise) / (sunset - sunrise)) * 1e4) / 1e4)
