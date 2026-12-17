import React, { useEffect, useId, useRef, useState } from 'react'
import { API_URL } from '../../../app/config'
import { Link } from 'react-router-dom'
import { Eye, EyeOff, AlertCircle, CheckCircle2, Loader2 } from 'lucide-react'
import BlackHole from './BlackHole'
import { Brand } from '../../shared/Brand'

/*
 * Auth design tokens (translucent, command-palette style)
 *   glass   gradient rgba(40,40,44,.72) -> rgba(14,14,16,.82) + blur 28px, saturate
 *   text    #EDEDEF   muted #8B8B93   faint #5F5F66   hairline rgba(255,255,255,.08)
 *   rows    rgba(255,255,255,.045) -> hover .065 -> focus .09 (like a selected list row)
 *   accent  #FFB347 (brand gold, from the black hole), used sparingly
 * Type: Inter. Heading 31px semibold, description 15px muted, labels 13px medium.
 */

const AUTH_CSS = `
  /* browser autofill stays on-palette */
  .auth-input:-webkit-autofill,
  .auth-input:-webkit-autofill:hover,
  .auth-input:-webkit-autofill:focus {
    -webkit-text-fill-color: #EDEDEF;
    caret-color: #EDEDEF;
    -webkit-box-shadow: 0 0 0 1000px #000 inset;
    transition: background-color 9999s ease-out 0s;
  }
  /* glass column: a soft diagonal light streak, like light across frosted glass */
  .auth-glass::before {
    content: ''; position: absolute; inset: 0; pointer-events: none;
    background: linear-gradient(115deg, transparent 30%, rgba(255,255,255,.045) 48%, transparent 62%);
  }
  /* cursor spotlight on the glass */
  .auth-glass::after {
    content: ''; position: absolute; inset: 0; pointer-events: none;
    background: radial-gradient(520px circle at var(--mx, 50%) var(--my, -20%), rgba(255,255,255,.055), transparent 60%);
    opacity: var(--spot, 0); transition: opacity .4s ease;
  }
  /* Sign in <-> Create account: page switch via the View Transitions API */
  ::view-transition-old(root), ::view-transition-new(root) { animation: none; }
  /* keep the live black hole on screen: show the old canvas, hide the new one until it's drawn */
  ::view-transition-old(auth-space) { animation: none; }
  ::view-transition-new(auth-space) { display: none; }
  ::view-transition-old(auth-form) { animation: authFormOut .2s ease-in both; }
  ::view-transition-new(auth-form) { animation: authFormIn .42s cubic-bezier(.2,.8,.2,1) .08s both; }
  ::view-transition-group(auth-pill) { animation-duration: .38s; animation-timing-function: cubic-bezier(.2,.8,.2,1); }
  @keyframes authFormOut { to { opacity: 0; transform: translateY(-10px); filter: blur(4px); } }
  @keyframes authFormIn { from { opacity: 0; transform: translateY(12px); filter: blur(4px); } }
  @media (prefers-reduced-motion: reduce) {
    ::view-transition-old(auth-form), ::view-transition-new(auth-form), ::view-transition-group(auth-pill) { animation: none; }
  }
  /* button sheen */
  @keyframes auth-sheen { from { transform: translateX(-120%) skewX(-20deg) } to { transform: translateX(220%) skewX(-20deg) } }
  .auth-btn:hover .auth-sheen { animation: auth-sheen .9s ease-out }
  @media (prefers-reduced-motion: reduce) {
    .auth-btn:hover .auth-sheen { animation: none }
    .auth-glass::after { transition: none }
  }
`

// Shell. Desktop: full-bleed space, hole on the right, glass panel on the left.
// Phones: the hole is a band across the top; the panel sits below it.
// `mode` ('login' | 'register') shows the Sign in / Create account switch.
// (`eyebrow` is accepted for compatibility but intentionally not rendered.)
// eslint-disable-next-line no-unused-vars
export function AuthLayout({ eyebrow, mode, title, subtitle, children, footer, warp = false, onWarped }) {
  const panelRef = useRef(null)
  const contentRef = useRef(null)

  // Sign-in exit (~1.5s): the card spirals into the black hole while the shader
  // collapses the horizon over the screen; then onWarped() navigates home.
  // The motion is one continuous curve sampled into 60 keyframes (no velocity
  // jumps between hand-made steps). Transform/opacity/filter only.
  useEffect(() => {
    if (!warp) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduce) { onWarped?.(); return }

    const DURATION = 1500
    const anims = []
    const panel = panelRef.current
    const content = contentRef.current

    // logo + tagline simply fade
    content?.querySelectorAll('[data-warp-fade]').forEach((el) => {
      anims.push(el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 350, easing: 'ease-out', fill: 'forwards' }))
    })

    if (panel) {
      panel.style.willChange = 'transform, opacity, filter'

      const wide = window.innerWidth >= 1024
      const hx = wide ? window.innerWidth * 0.66 : window.innerWidth * 0.5
      const hy = wide ? window.innerHeight * 0.5 : window.innerHeight * 0.19
      const rect = panel.getBoundingClientRect()
      const cx = rect.left + rect.width / 2
      const cy = rect.top + rect.height / 2
      const R0 = Math.hypot(cx - hx, cy - hy)
      const th0 = Math.atan2(cy - hy, cx - hx)      // angle of the card as seen from the hole
      const SWEEP = -1.25                            // radians of orbit, same sense as the disk
      const th0deg = (th0 * 180) / Math.PI

      // E: 0 -> 1, starts at rest, accelerates smoothly into the plunge
      const E = (u) => u * u * (0.35 + 0.65 * u)
      const frames = []
      const N = 60
      for (let i = 0; i <= N; i++) {
        const u = i / N
        const e = E(u)
        const R = R0 * (1 - e)
        const th = th0 + SWEEP * Math.pow(e, 1.4)    // orbit swings faster as it falls in
        const dx = hx + R * Math.cos(th) - cx
        const dy = hy + R * Math.sin(th) - cy
        const turn = ((th - th0) * 180) / Math.PI     // the card turns with its orbit
        const size = Math.pow(1 - e, 0.75)
        const radial = Math.max(0.002, size * (1 + 2.2 * e * e))      // stretched toward the hole
        const tangential = Math.max(0.002, size * (1 - 0.75 * e))     // squeezed across it
        // heat up near the disk, then redshift and dim at the horizon
        const heat = Math.sin(Math.min(1, e / 0.75) * Math.PI) * 0.9
        const red = Math.max(0, (e - 0.55) / 0.45)
        frames.push({
          offset: u,
          transform:
            `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) rotate(${turn.toFixed(2)}deg) ` +
            `rotate(${th0deg.toFixed(2)}deg) scale(${radial.toFixed(4)}, ${tangential.toFixed(4)}) rotate(${(-th0deg).toFixed(2)}deg)`,
          filter:
            `drop-shadow(0 0 ${(28 * heat).toFixed(1)}px rgba(255,170,60,${(0.55 * heat).toFixed(2)})) ` +
            `sepia(${(0.25 * heat + red).toFixed(2)}) saturate(${(1 + 2 * red).toFixed(2)}) ` +
            `hue-rotate(${(-38 * red).toFixed(1)}deg) brightness(${(1 + 0.25 * heat - 0.85 * red).toFixed(2)})`,
          opacity: u < 0.88 ? 1 : Math.max(0, 1 - (u - 0.88) / 0.12),
        })
      }
      anims.push(panel.animate(frames, { duration: DURATION, easing: 'linear', fill: 'forwards' }))
    }

    const done = setTimeout(() => onWarped?.(), DURATION + 150)
    return () => { clearTimeout(done); anims.forEach((x) => x.cancel()) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [warp])

  const glassRef = useRef(null)
  const onMove = (e) => {
    const el = glassRef.current
    if (!el) return
    const r = el.getBoundingClientRect()
    el.style.setProperty('--mx', `${e.clientX - r.left}px`)
    el.style.setProperty('--my', `${e.clientY - r.top}px`)
    el.style.setProperty('--spot', '1')
  }
  const onLeave = () => glassRef.current?.style.setProperty('--spot', '0')

  return (
    <div className="dark relative min-h-dvh overflow-hidden bg-black text-[#EDEDEF] font-['Inter'] antialiased [color-scheme:dark] selection:bg-white/20">
      <style>{AUTH_CSS}</style>

      <div className="absolute inset-x-0 top-0 h-[38vh] lg:inset-0 lg:h-auto" style={{ viewTransitionName: 'auth-space' }}>
        <BlackHole className="h-full w-full" collapse={warp} />
        <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-b from-transparent to-black lg:hidden" />
        {/* desktop: space fades to black toward the left, crisp on the right */}
        <div aria-hidden="true" className="absolute inset-0 hidden bg-[linear-gradient(to_right,#000_0%,rgba(0,0,0,0.9)_12%,rgba(0,0,0,0.6)_20%,rgba(0,0,0,0.22)_26%,transparent_31%)] lg:block" />
      </div>

      <div ref={contentRef} inert={warp} className="relative flex min-h-dvh pt-[30vh] lg:pt-0">
        {/* full-height translucent column (phones: a sheet below the black hole) */}
        <section
          onPointerMove={onMove}
          onPointerLeave={onLeave}
          className="relative flex w-full flex-col lg:min-h-dvh lg:w-[min(560px,46vw)]"
        >
          {/* phones: plain dark sheet under the black hole band (desktop: no panel at all) */}
          <div ref={glassRef} data-warp-fade aria-hidden="true" className="absolute inset-0 rounded-t-[28px] bg-black lg:hidden" />

          <header data-warp-fade className="relative hidden items-center px-12 pt-10 lg:flex">
            <Link to="/" aria-label="Lumine home" className="inline-flex rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40">
              <Brand size={17} />
            </Link>
          </header>

          <main className="relative flex flex-1 items-start justify-center px-6 pt-8 pb-10 sm:px-12 lg:items-center lg:pt-0">
            <div ref={panelRef} style={{ viewTransitionName: 'auth-form' }} className="relative w-full max-w-[400px] [text-shadow:0_1px_12px_rgba(0,0,0,0.55)]">
              {mode && <ModeSwitch mode={mode} />}

              <h1 className="text-[30px] sm:text-[32px] font-semibold leading-[1.15] tracking-[-0.025em] text-balance">
                {title}
              </h1>
              {subtitle && <p className="mt-2 text-[15px] leading-relaxed text-[#8B8B93]">{subtitle}</p>}
              <div className="mt-8">{children}</div>
              {footer && <p className="mt-7 text-center text-[14px] text-[#8B8B93]">{footer}</p>}
            </div>
          </main>

        </section>
      </div>
    </div>
  )
}

// Sign in / Create account: a segmented control; the raised segment is the current page.
function ModeSwitch({ mode }) {
  const tab = (to, id, label) => (
    <Link
      to={to}
      viewTransition
      aria-current={mode === id ? 'page' : undefined}
      className={`relative z-10 flex-1 rounded-lg py-2 text-center text-[13px] font-medium transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 ${
        mode === id ? 'text-[#EDEDEF]' : 'text-[#8B8B93] hover:text-[#EDEDEF]'
      }`}
    >
      {label}
    </Link>
  )
  return (
    <nav aria-label="Account" className="relative mb-9 flex rounded-xl border border-white/[0.08] bg-white/[0.03] p-1">
      <span
        aria-hidden="true"
        className={`absolute inset-y-1 w-[calc(50%-4px)] rounded-lg bg-white/[0.1] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition-transform duration-300 ease-out ${
          mode === 'register' ? 'translate-x-full' : 'translate-x-0'
        }`}
        style={{ left: 4, viewTransitionName: 'auth-pill' }}
      />
      {tab('/login', 'login', 'Sign in')}
      {tab('/register', 'register', 'Create account')}
    </nav>
  )
}

/**
 * Text box styled like a command-palette row: label above, an icon tile, and a
 * row that brightens on hover and lights up on focus (like a selected item).
 * Password fields get a show/hide toggle and a Caps Lock warning.
 */
export function Field({ label, error, hint, type = 'text', icon: Icon, right, className = '', onKeyDown, onKeyUp, onBlur, ...props }) {
  const id = useId()
  const [show, setShow] = useState(false)
  const [caps, setCaps] = useState(false)
  const isPassword = type === 'password'
  const checkCaps = (e) => { if (isPassword && e.getModifierState) setCaps(e.getModifierState('CapsLock')) }
  const message = error || (isPassword && caps ? 'Caps Lock is on' : hint)

  return (
    <div className={`relative ${className}`}>
      <div className="mb-2 flex items-baseline justify-between">
        <label htmlFor={id} className="text-[13px] font-medium text-[#A1A1AA]">{label}</label>
      </div>
      <div
        className={`group relative flex h-12 items-center gap-3 rounded-xl border px-2 transition-[background-color,border-color,box-shadow] duration-150
          ${error
            ? 'border-[#FF6B6B]/50 bg-[#1F1416]'
            : 'border-white/[0.16] bg-black hover:bg-[#0A0A0B] hover:border-white/[0.22] focus-within:border-white/[0.3] focus-within:bg-[#0E0E10] focus-within:shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_0_0_3px_rgba(255,255,255,0.04)]'}`}
      >
        {Icon && (
          <span
            aria-hidden="true"
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors duration-150 ${
              error
                ? 'border-[#FF6B6B]/30 bg-[#FF6B6B]/10 text-[#FF8A8A]'
                : 'border-white/[0.08] bg-gradient-to-b from-white/[0.08] to-white/[0.02] text-[#8B8B93] group-focus-within:border-[#FFB347]/30 group-focus-within:from-[#FFB347]/25 group-focus-within:to-[#FFB347]/5 group-focus-within:text-[#FFC47A]'
            }`}
          >
            <Icon size={16} strokeWidth={1.8} />
          </span>
        )}
        <input
          id={id}
          type={isPassword && show ? 'text' : type}
          aria-invalid={!!error}
          aria-describedby={message ? `${id}-msg` : undefined}
          onKeyDown={(e) => { checkCaps(e); onKeyDown?.(e) }}
          onKeyUp={(e) => { checkCaps(e); onKeyUp?.(e) }}
          onBlur={(e) => { setCaps(false); onBlur?.(e) }}
          className={`auth-input h-full min-w-0 flex-1 bg-transparent text-[15px] text-[#EDEDEF] outline-none placeholder:text-[#6B6B73] ${Icon ? '' : 'pl-2'} ${isPassword ? 'pr-1' : 'pr-2'}`}
          {...props}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShow((v) => !v)}
            aria-label={show ? 'Hide password' : 'Show password'}
            aria-pressed={show}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#8B8B93] transition-colors hover:bg-white/[0.08] hover:text-[#EDEDEF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
          >
            {show ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        )}
      </div>
      {/* shown beside the label, but after the box for the Tab key */}
      {right && <div className="absolute right-0 top-0 flex">{right}</div>}
      {message && (
        <p
          id={`${id}-msg`}
          aria-live="polite"
          className={`mt-2 text-[12.5px] ${error ? 'text-[#FF8A8A]' : caps && isPassword ? 'text-[#FFB347]' : 'text-[#6E6E76]'}`}
        >
          {message}
        </p>
      )}
    </div>
  )
}

export function FormAlert({ children, tone = 'error' }) {
  // render nothing unless there is real text (an empty string still counts as a child)
  const hasContent = React.Children.toArray(children).some((c) => (typeof c === 'string' ? c.trim() : !!c))
  if (!hasContent) return null
  const Sign = tone === 'success' ? CheckCircle2 : AlertCircle
  const tones = {
    error: 'border-[#FF6B6B]/25 bg-[#FF6B6B]/[0.08] text-[#FFB4B4]',
    info: 'border-[#FFB347]/25 bg-[#FFB347]/[0.07] text-[#FFD9A6]',
    success: 'border-[#4CC38A]/25 bg-[#4CC38A]/[0.08] text-[#B4E8CE]',
  }
  return (
    <div role="alert" className={`mb-6 flex items-start gap-2.5 rounded-xl border px-4 py-3 text-[13.5px] leading-relaxed ${tones[tone]}`}>
      <Sign size={16} className="mt-0.5 shrink-0" />
      <div>{children}</div>
    </div>
  )
}

export const BackToSignIn = () => (
  <Link to="/login" className="rounded underline-offset-4 transition-colors hover:text-[#EDEDEF] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40">Back to sign in</Link>
)

export function SubmitButton({ loading, children }) {
  return (
    <button
      type="submit"
      disabled={loading}
      className="auth-btn group relative flex h-12 w-full items-center justify-center gap-2 overflow-hidden rounded-xl bg-[#EDEDEF] text-[15px] font-semibold text-black shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_8px_24px_-10px_rgba(255,255,255,0.35)] transition-[background-color,transform,box-shadow] duration-150 hover:bg-white active:scale-[0.985] disabled:cursor-wait disabled:opacity-75 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/25"
    >
      <span aria-hidden="true" className="auth-sheen pointer-events-none absolute inset-y-0 left-0 w-1/3 -translate-x-[120%] bg-gradient-to-r from-transparent via-white to-transparent opacity-80" />
      {loading && <Loader2 size={17} className="relative animate-spin" />}
      <span className="relative">{children}</span>
    </button>
  )
}

const GOOGLE_AUTH_URL = `${API_URL}/auth/google`

/** "Continue with Google" + an "or" divider. A full-page redirect into the OAuth flow. */
export function GoogleButton({ label = 'Continue with Google' }) {
  const [going, setGoing] = useState(false)
  return (
    <>
      <a
        href={GOOGLE_AUTH_URL}
        onClick={() => setGoing(true)}
        aria-busy={going}
        className="flex h-12 w-full items-center justify-center gap-3 rounded-xl border border-white/[0.16] bg-black text-[15px] font-medium text-[#EDEDEF] transition-colors hover:border-white/[0.24] hover:bg-[#0E0E10] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/20"
      >
        {going ? (
          <Loader2 size={17} className="animate-spin" />
        ) : (
          <svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true">
            <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/>
            <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/>
            <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/>
            <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/>
          </svg>
        )}
        {going ? 'Redirecting to Google…' : label}
      </a>
      <div className="my-6 flex items-center gap-3 text-[12px] text-[#6E6E76]" aria-hidden="true">
        <span className="h-px flex-1 bg-white/[0.08]" />
        or continue with email
        <span className="h-px flex-1 bg-white/[0.08]" />
      </div>
    </>
  )
}

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
