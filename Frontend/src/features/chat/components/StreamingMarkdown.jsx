import React, { useEffect, useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import { useReducedMotion } from 'framer-motion'

/**
 * Renders markdown that "types itself in".
 *
 * The visible text chases `text`: every 10–15 ms it reveals an irregular
 * chunk of the remaining characters. That works for both data sources:
 *  - today: the backend returns the full answer at once → it streams out;
 *  - later: a real token stream keeps growing `text` → the reveal keeps up,
 *    smoothing out bursty network chunks.
 *
 * Props
 *  - text:        the full (or so-far-received) answer
 *  - animate:     false for history messages (render instantly)
 *  - onProgress:  called after each reveal step (for stick-to-bottom scrolling)
 *  - onDone:      called once the reveal has caught up with `text` and `final` is true
 *  - final:       true once no more text will arrive (default true)
 */
export default function StreamingMarkdown({ text, animate = true, final = true, onProgress, onDone, className = '' }) {
  const reduceMotion = useReducedMotion()
  const instant = !animate || reduceMotion
  const [shown, setShown] = useState(instant ? text.length : 0)
  const doneRef = useRef(false)
  const cbRef = useRef({ onProgress, onDone })
  cbRef.current = { onProgress, onDone }

  useEffect(() => {
    if (instant) {
      setShown(text.length)
      return
    }
    if (shown >= text.length) return

    const delay = 10 + Math.random() * 5 // 10–15 ms
    const timer = setTimeout(() => {
      setShown((cur) => {
        const remaining = text.length - cur
        // irregular chunk size; grows with the backlog so long answers don't drag
        const base = Math.max(2, Math.ceil(remaining / 120))
        const step = Math.min(remaining, base + Math.floor(Math.random() * (base + 3)))
        // don't stop mid-word if the word ends soon
        let next = cur + step
        const space = text.indexOf(' ', next)
        if (space !== -1 && space - next < 4) next = space + 1
        return Math.min(next, text.length)
      })
    }, delay)
    return () => clearTimeout(timer)
  }, [shown, text, instant])

  useEffect(() => {
    cbRef.current.onProgress?.()
    const caughtUp = shown >= text.length
    if (caughtUp && final && !doneRef.current) {
      doneRef.current = true
      cbRef.current.onDone?.()
    }
  }, [shown, text.length, final])

  const streaming = shown < text.length || !final

  return (
    <div className={`${className} ${streaming ? 'is-streaming' : ''}`} aria-busy={streaming}>
      <ReactMarkdown>{text.slice(0, shown)}</ReactMarkdown>
    </div>
  )
}
