import React from 'react'

function strengthOf(pw) {
  let score = 0
  if (pw.length >= 6) score++
  if (pw.length >= 10) score++
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++
  if (/\d/.test(pw)) score++
  if (/[^A-Za-z0-9]/.test(pw)) score++
  return Math.min(score, 4)
}
const STRENGTH = [
  { label: 'Too short', color: 'bg-[#E5484D]' },
  { label: 'Weak', color: 'bg-[#E5484D]' },
  { label: 'Okay', color: 'bg-[#F5A524]' },
  { label: 'Good', color: 'bg-[#FFB347]' },
  { label: 'Strong', color: 'bg-[#30A46C]' },
]

/** A four-step meter under a new password; nothing while the box is empty. */
export function PasswordStrength({ password }) {
  if (!password) return null
  const strength = strengthOf(password)
  const s = STRENGTH[strength]
  return (
    <div className="mt-2.5 flex items-center gap-3" aria-live="polite">
      <div className="flex flex-1 gap-1.5">
        {[1, 2, 3, 4].map((i) => (
          <span
            key={i}
            className={`h-1 flex-1 rounded-full transition-colors ${i <= strength ? s.color : 'bg-white/[0.08]'}`}
          />
        ))}
      </div>
      <span className="w-14 text-right text-[12px] text-[#9AA0A6]">{s.label}</span>
    </div>
  )
}
