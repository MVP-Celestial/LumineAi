import React, { useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { AtSign, Lock, Mail, MailCheck, User } from 'lucide-react'
import { useAuth } from '../hook/useAuth'
import { AuthLayout, Field, FormAlert, SubmitButton, GoogleButton, EMAIL_RE } from '../components/AuthUI'
import { PasswordStrength } from '../components/PasswordStrength'
import { ResendVerification } from '../components/ResendVerification'

// Mirrors Backend/src/validators/auth.validator.js
function validate({ name, username, email, password }) {
  const e = {}
  const n = name.trim()
  if (!n) e.name = 'Enter your name'
  else if (n.length < 2 || n.length > 80) e.name = 'Name must be 2–80 characters'

  const u = username.trim()
  if (!u) e.username = 'Choose a username'
  else if (u.length < 3 || u.length > 30) e.username = 'Username must be 3–30 characters'
  else if (!/^[a-z0-9_]+$/.test(u)) e.username = 'Use lowercase letters, numbers and underscores only'

  if (!email.trim()) e.email = 'Enter your email'
  else if (!EMAIL_RE.test(email.trim())) e.email = 'That email doesn’t look right'

  if (!password) e.password = 'Choose a password'
  else if (password.length < 6) e.password = 'Use at least 6 characters'
  return e
}

const Register = () => {
  const [form, setForm] = useState({ name: '', username: '', email: '', password: '' })
  const [errors, setErrors] = useState({})
  const [touched, setTouched] = useState({})
  const [serverError, setServerError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [sentTo, setSentTo] = useState('')
  const [emailSent, setEmailSent] = useState(true)

  const user = useSelector((s) => s.auth.user)
  const loading = useSelector((s) => s.auth.loading)
  const { handleRegister } = useAuth()

  if (!loading && user) return <Navigate to="/" replace />

  const update = (key) => (e) => {
    let value = e.target.value
    if (key === 'username') value = value.toLowerCase().replace(/\s/g, '_')
    const next = { ...form, [key]: value }
    setForm(next)
    setServerError('')
    if (touched[key]) setErrors(validate(next))
  }
  // Errors appear only after a submit attempt; after that they update as you type.
  const blur = (key) => () => {
    if (touched[key]) setErrors(validate(form))
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    const found = validate(form)
    setErrors(found)
    setTouched({ name: true, username: true, email: true, password: true })
    if (Object.keys(found).length) return

    setSubmitting(true)
    const payload = {
      name: form.name.trim(),
      username: form.username.trim(),
      email: form.email.trim(),
      password: form.password,
    }
    const res = await handleRegister(payload)
    setSubmitting(false)

    if (res.ok) { setEmailSent(res.emailSent); setSentTo(payload.email) }
    else {
      setErrors(res.fieldErrors || {})
      setServerError(res.message || '')
    }
  }

  if (sentTo) {
    return (
      <AuthLayout eyebrow="Almost there" title={emailSent ? 'Check your inbox' : 'Your account is ready'}>
        <div className="rounded-[14px] border border-white/[0.09] bg-white/[0.035] p-6">
          <MailCheck size={28} className="mb-4 text-[#FFB347]" />
          <p className="text-[15px] leading-relaxed text-[#C9C6C1]">
            {emailSent ? 'We sent a verification link to' : 'But we couldn’t send the verification link to'} <span className="font-semibold text-[#E8E6E3]">{sentTo}</span>.{' '}
            {emailSent ? 'Open it to activate your account, then sign in.' : 'Try sending it again in a moment.'}
          </p>
          <div className="mt-3 text-[13px] leading-relaxed text-[#8B8B93]">
            {emailSent && 'Can’t find it? Check your spam folder. '}<ResendVerification email={sentTo} />
          </div>
        </div>
        <Link
          to="/login"
          className="mt-6 flex w-full items-center justify-center rounded-xl h-[52px] bg-[#F6EBDD] px-5 text-[15px] font-semibold text-black hover:bg-[#FFB347]"
        >
          Go to sign in
        </Link>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout
      mode="register"
      eyebrow="Create account"
      title="Welcome to LumineAi"
    >
      <GoogleButton label="Sign up with Google" />
      <FormAlert>{serverError}</FormAlert>

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Full name"
            name="name"
          icon={User}
            autoComplete="name"
            autoFocus
            placeholder="Ada Lovelace"
            value={form.name}
            onChange={update('name')}
            onBlur={blur('name')}
            error={touched.name && errors.name}
          />
          <Field
            label="Username"
            name="username"
          icon={AtSign}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="ada_l"
            value={form.username}
            onChange={update('username')}
            onBlur={blur('username')}
            error={touched.username && errors.username}
          />
        </div>
        <Field
          label="Email"
          type="email"
          name="email"
          icon={Mail}
          autoComplete="email"
          inputMode="email"
          placeholder="you@example.com"
          value={form.email}
          onChange={update('email')}
          onBlur={blur('email')}
          error={touched.email && errors.email}
        />
        <div>
          <Field
            label="Password"
            type="password"
            name="password"
          icon={Lock}
            autoComplete="new-password"
            placeholder="At least 6 characters"
            value={form.password}
            onChange={update('password')}
            onBlur={blur('password')}
            error={touched.password && errors.password}
          />
          <PasswordStrength password={form.password} />
        </div>

        <div className="pt-2" />
        <SubmitButton loading={submitting}>{submitting ? 'Creating account…' : 'Create account'}</SubmitButton>
      </form>
    </AuthLayout>
  )
}

export default Register
