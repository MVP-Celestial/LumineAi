import React, { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Lock } from 'lucide-react'
import { useAuth } from '../hook/useAuth'
import { AuthLayout, BackToSignIn, Field, FormAlert, SubmitButton } from '../components/AuthUI'
import { PasswordStrength } from '../components/PasswordStrength'

// Opened from the link in the reset email: /reset-password#token=…
const ResetPassword = () => {
  const { hash } = useLocation()
  const navigate = useNavigate()
  const token = new URLSearchParams(hash.slice(1)).get('token')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [serverError, setServerError] = useState('')
  const [deadLink, setDeadLink] = useState(false) // expired, or used before
  const [saving, setSaving] = useState(false)
  const { handleResetPassword } = useAuth()

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (password.length < 6) { setError(password ? 'Use at least 6 characters' : 'Choose a password'); return }
    setServerError('')
    setSaving(true)
    const res = await handleResetPassword({ token, password })
    setSaving(false)
    if (res.ok) navigate('/login', { replace: true, state: { reason: 'reset' } })
    else if (res.code === 'link') setDeadLink(true)
    else { setError(res.fieldErrors.password || ''); setServerError(res.message || res.fieldErrors.token || '') }
  }

  if (!token || deadLink) {
    return (
      <AuthLayout
        title="This link doesn’t work"
        subtitle={token ? 'It has expired or was already used. Each link works once, for one hour.' : 'Part of it is missing. Open the link straight from the email, or ask for a new one.'}
        footer={<BackToSignIn />}
      >
        <Link
          to="/forgot-password"
          className="flex h-12 w-full items-center justify-center rounded-xl bg-[#EDEDEF] text-[15px] font-semibold text-black transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/25"
        >
          Get a new link
        </Link>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout title="Choose a new password" subtitle="You’ll use it the next time you sign in." footer={<BackToSignIn />}>
      <FormAlert>{serverError}</FormAlert>
      <form onSubmit={handleSubmit} noValidate className="space-y-6">
        <div>
          <Field
            label="New password" type="password" name="password" icon={Lock} autoComplete="new-password" autoFocus
            placeholder="At least 6 characters" value={password} error={error}
            onChange={(e) => { setPassword(e.target.value); setError(''); setServerError('') }}
          />
          <PasswordStrength password={password} />
        </div>
        <SubmitButton loading={saving}>{saving ? 'Saving…' : 'Save password'}</SubmitButton>
      </form>
    </AuthLayout>
  )
}

export default ResetPassword
