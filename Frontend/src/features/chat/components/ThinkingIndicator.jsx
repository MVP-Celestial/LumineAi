import React, { useEffect, useState } from 'react'
import { ThinkingOrb } from 'thinking-orbs'

// Steps in order. Each one is driven by a real signal:
//  0 working   → request sent, nothing more specific reported yet
//  1 searching → server: the agent's searchInternet tool started
//  2 composing → server: search finished, model is writing the answer
const STEPS = [
  { state: 'working', label: 'Thinking…' },
  { state: 'searching', label: 'Searching sources…' },
  { state: 'composing', label: 'Writing the answer…' },
]
const STEP_OF = Object.fromEntries(STEPS.map((s, i) => [s.state, i]))

/**
 * Vertical timeline of what the assistant is doing.
 * Mount once per in-flight request (key it by requestId) and unmount when the
 * request settles; that clears the socket listener and every orb's animation loop.
 */
export default function ThinkingIndicator({ requestId, socket, dark }) {
  const [step, setStep] = useState(0)

  useEffect(() => {
    if (!socket) return
    const onStatus = (evt) => {
      if (evt?.requestId !== requestId || !(evt.state in STEP_OF)) return
      // only move forward: a 2nd search mid-answer shouldn't rewind the timeline
      setStep((cur) => Math.max(cur, STEP_OF[evt.state]))
    }
    socket.on('chat:status', onStatus)
    return () => socket.off('chat:status', onStatus)
  }, [socket, requestId])

  const visible = STEPS.slice(0, step + 1)

  return (
    <div role="status" aria-live="polite">
      <ol>
        {visible.map((s, i) => {
          const active = i === step
          const last = i === visible.length - 1
          return (
            <li key={s.state} className="tl-step-in flex gap-3">
              {/* left rail: orb + the line that draws down to the next step */}
              <div className="flex w-7 flex-col items-center">
                <div className={`flex h-7 w-7 items-center justify-center transition-opacity duration-300 ${active ? 'opacity-100' : 'opacity-50'}`}>
                  <ThinkingOrb
                    state={s.state}
                    size={20}
                    theme={dark ? 'dark' : 'light'}
                    paused={!active}
                    aria-hidden="true"
                  />
                </div>
                {!last && <div className="tl-line-in my-1 min-h-3 w-[1.5px] flex-1 rounded-full bg-[#E4DED2] dark:bg-neutral-800" />}
              </div>

              {/* label */}
              <p
                className={`pt-1 text-[13.5px] leading-5 transition-colors duration-300 ${last ? '' : 'pb-4'} ${
                  active
                    ? 'opacity-100 text-[#1B1B1B] dark:text-neutral-200'
                    : 'opacity-50 text-[#6B6560] dark:text-neutral-500'
                }`}
              >
                {s.label}
              </p>
            </li>
          )
        })}
      </ol>

      {/* the answer is being written: show where it will appear */}
      {step === STEPS.length - 1 && (
        <div className="tl-step-in mt-4 space-y-2.5" aria-hidden="true">
          {['w-[92%]', 'w-[78%]', 'w-[60%]'].map((w) => (
            <div key={w} className={`h-3 ${w} rounded-full bg-[#E4DED2] dark:bg-[#26272A] motion-safe:animate-pulse`} />
          ))}
        </div>
      )}

      <style>{`
        @keyframes tlStepIn { from { opacity: 0; transform: translateY(6px) } to { opacity: 1; transform: none } }
        @keyframes tlLineIn { from { transform: scaleY(0) } to { transform: scaleY(1) } }
        .tl-step-in { animation: tlStepIn 250ms ease-out both }
        .tl-line-in { transform-origin: top; animation: tlLineIn 300ms ease-out both }
        @media (prefers-reduced-motion: reduce) { .tl-step-in, .tl-line-in { animation: none } }
      `}</style>
    </div>
  )
}
