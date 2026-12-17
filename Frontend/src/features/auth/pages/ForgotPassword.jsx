import React, { useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Mail, MailCheck } from 'lucide-react'
import { useAuth } from '../hook/useAuth'
import { AuthLayout, BackToSignIn, EMAIL_RE, Field, FormAlert, SubmitButton } from '../components/AuthUI'

const ForgotPassword = () => {
  const location = useLocation()
  const [email, setEmail] = useState(location.state?.email || '') // typed on the sign-in page already
  const [error, setError] = useState('')
  const [serverError, setServerError] = useState('')
  const [sending, setSending] = useState(false)
  const [sentTo, setSentTo] = useState('')
  const { handleForgotPassword } = useAuth()

  const handleSubmit = async (event) => {
    event.preventDefault()
    const to = email.trim()
    if (!EMAIL_RE.test(to)) { setError(to ? 'That email doesn’t look right' : 'Enter your email'); return }
    setServerError('')
    setSending(true)
    const res = await handleForgotPassword(to)
    setSending(false)
    if (res.ok) setSentTo(to)
    else { setError(res.fieldErrors.email || ''); setServerError(res.message || '') }
  }

  if (sentTo) {
    return (
      <AuthLayout title="Check your inbox" footer={<BackToSignIn />}>
        <div role="status" className="rounded-[14px] border border-white/[0.09] bg-white/[0.035] p-6">
          <MailCheck size={28} className="mb-4 text-[#FFB347]" />
          <p className="text-[15px] leading-relaxed text-[#C9C6C1]">
            If <span className="font-semibold text-[#E8E6E3]">{sentTo}</span> has an account, a link to choose
            a new password is on its way. It works for one hour.
          </p>
          <p className="mt-3 text-[13px] leading-relaxed text-[#8B8B93]">
            Can’t find it? Check your spam folder, or{' '}
            <button
              type="button"
              onClick={() => setSentTo('')}
              className="rounded font-medium text-[#EDEDEF] underline decoration-white/30 underline-offset-4 transition-colors hover:decoration-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
            >
              try again
            </button>.
          </p>
        </div>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout
      title="Forgot your password?"
      subtitle="Enter your email and we’ll send you a link to choose a new one."
      footer={<BackToSignIn />}
    >
      <FormAlert>{serverError}</FormAlert>
      <form onSubmit={handleSubmit} noValidate className="space-y-6">
        <Field
          label="Email" type="email" name="email" icon={Mail} autoComplete="email" inputMode="email" autoFocus
          placeholder="you@example.com" value={email} error={error}
          onChange={(e) => { setEmail(e.target.value); setError(''); setServerError('') }}
        />
        <SubmitButton loading={sending}>{sending ? 'Sending…' : 'Send link'}</SubmitButton>
      </form>
    </AuthLayout>
  )
}

export default ForgotPassword
