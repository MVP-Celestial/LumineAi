import React, { useState } from 'react'
import { useAuth } from '../hook/useAuth'

/** "Send it again" for the verification email. Says what happened in its own place. */
export function ResendVerification({ email }) {
  const [state, setState] = useState('idle') // idle | sending | sent | an error message
  const { handleResendVerification } = useAuth()

  const send = async () => {
    setState('sending')
    const res = await handleResendVerification(email)
    setState(res.ok ? 'sent' : res.message || 'The email couldn’t be sent. Please try again.')
  }

  const button = (
    <button
      type="button"
      onClick={send}
      disabled={state === 'sending'}
      className="rounded font-medium text-[#EDEDEF] underline decoration-white/30 underline-offset-4 transition-colors hover:decoration-white disabled:cursor-wait disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
    >
      {state === 'sending' ? 'Sending…' : 'Send it again'}
    </button>
  )
  return (
    <span role="status">
      {state === 'sent' ? <>Sent again to {email}.</> : <>{state !== 'idle' && state !== 'sending' && `${state} `}{button}</>}
    </span>
  )
}
