import React, { useEffect, useRef, useState } from 'react'
import {
  Check, CircleHelp, CircleUserRound, CreditCard, Database, Download, Keyboard, MessageSquareWarning, SlidersHorizontal, X,
} from 'lucide-react'
import { LANGUAGES, usePreferences, setPreference } from '../../shared/preferences'
import { install, useInstallStatus } from '../../shared/install'
import { SHORTCUTS } from '../shortcuts'
import { changePassword, deleteAccount, deleteAllChats, exportData, sendReport, updateMe } from '../service/settings.api'

const SECTIONS = [
  { id: 'account', label: 'Account', icon: CircleUserRound },
  { id: 'preferences', label: 'Preferences', icon: SlidersHorizontal },
  { id: 'data', label: 'Your data', icon: Database },
  { id: 'plan', label: 'Plan', icon: CreditCard },
  { id: 'shortcuts', label: 'Shortcuts', icon: Keyboard },
  { id: 'install', label: 'Install app', icon: Download },
  { id: 'help', label: 'Help', icon: CircleHelp },
  { id: 'report', label: 'Report a problem', icon: MessageSquareWarning },
]

const inputCls =
  'w-full rounded-lg border border-[#D8D1C4] dark:border-[#3C3F41] bg-white dark:bg-[#131314] px-3 py-2 text-[14px] outline-none disabled:opacity-60 focus-visible:border-[#8E7BBE] focus-visible:ring-2 focus-visible:ring-[#8E7BBE]/30'
const primaryCls =
  'rounded-lg bg-[#1B1B1B] px-3.5 py-2 text-[13.5px] font-medium text-white hover:bg-[#333] disabled:opacity-45 dark:bg-[#E8E6E3] dark:text-[#131314] dark:hover:bg-white'
const quietCls =
  'rounded-lg border border-[#D8D1C4] dark:border-[#3C3F41] px-3.5 py-2 text-[13.5px] font-medium hover:bg-[#F1EDE6] dark:hover:bg-[#2A2A2C] disabled:opacity-45'
const dangerCls =
  'rounded-lg bg-[#C62A2F] px-3.5 py-2 text-[13.5px] font-medium text-white hover:bg-[#A72327] disabled:opacity-45'
const muted = 'text-[#6B6560] dark:text-[#9AA0A6]'
const errorText = 'text-[#C62A2F] dark:text-[#FF9592]'
const rule = 'border-[#E4DED2] dark:border-[#2E3033]'

// axios error -> { message, fields }
const readError = (err) => {
  const data = err.response?.data
  return {
    fields: Object.fromEntries((data?.errors || []).map((e) => [e.field, e.message])),
    message: data?.message || (err.response ? 'That didn’t work. Try again.' : 'Can’t reach the server. Check your connection and try again.'),
  }
}

/** Runs an async action and tracks { busy, done, error, fields } for its form. Resolves to false on failure. */
function useAction(fn) {
  const [state, setState] = useState({})
  const run = async () => {
    setState({ busy: true })
    try {
      await fn()
      setState({ done: true })
      return true
    } catch (err) {
      const { message, fields } = readError(err)
      setState({ error: Object.keys(fields).length ? null : message, fields })
      return false
    }
  }
  return [state, run, () => setState({})]
}

function Field({ label, hint, error, ...props }) {
  const id = `settings-${props.name}`
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium">{label}</label>
      <input id={id} className={inputCls} aria-invalid={!!error} aria-describedby={error || hint ? `${id}-note` : undefined} {...props} />
      {(error || hint) && <p id={`${id}-note`} className={`mt-1.5 text-[12.5px] ${error ? errorText : muted}`}>{error || hint}</p>}
    </div>
  )
}

const Status = ({ state, done }) => (
  <span role="status" className={`text-[13px] ${state.error ? errorText : 'text-[#2B7A4B] dark:text-[#6FCF97]'}`}>
    {state.error || (state.done ? done : '')}
  </span>
)

const Group = ({ title, text, children }) => (
  <section className={`border-t ${rule} pt-5 first:border-0 first:pt-0`}>
    <h3 className="text-[15px] font-semibold">{title}</h3>
    {text && <p className={`mt-1 max-w-[60ch] text-[13.5px] leading-relaxed ${muted}`}>{text}</p>}
    {children && <div className="mt-3.5">{children}</div>}
  </section>
)

// ---- sections ------------------------------------------------------------------

function Account({ user, onUser, onDeleted }) {
  const [name, setName] = useState(user?.name || '')
  const [username, setUsername] = useState(user?.username || '')
  const [profile, saveProfile, resetProfile] = useAction(async () => {
    const { user: saved } = await updateMe({ name, username })
    setName(saved.name)
    setUsername(saved.username)
    onUser(saved)
  })
  const dirty = name.trim() !== user?.name || username.trim() !== user?.username

  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' })
  const [pwState, savePw, resetPw] = useAction(() => changePassword(pw))

  const [deleting, setDeleting] = useState(false)
  const [confirm, setConfirm] = useState('')
  const [delState, remove, resetDel] = useAction(() => deleteAccount(confirm))
  const google = !!user?.provider && user.provider !== 'local'

  return (
    <div className="space-y-6">
      <Group title="Profile">
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); saveProfile() }}>
          <Field label="Name" name="name" autoComplete="name" value={name} error={profile.fields?.name}
            onChange={(e) => { setName(e.target.value); resetProfile() }} />
          <Field label="Username" name="username" autoComplete="username" value={username} error={profile.fields?.username}
            hint="Lowercase letters, numbers and underscores"
            onChange={(e) => { setUsername(e.target.value); resetProfile() }} />
          <Field label="Email" name="email" type="email" value={user?.email || ''} readOnly disabled hint="Your email can’t be changed here" />
          <div className="flex items-center gap-3">
            <button type="submit" disabled={!dirty || profile.busy} className={primaryCls}>{profile.busy ? 'Saving…' : 'Save profile'}</button>
            <Status state={profile} done="Profile saved" />
          </div>
        </form>
      </Group>

      {google ? (
        <Group title="Password" text="You sign in with Google, so there’s no Lumine password to manage." />
      ) : (
        <Group title="Password">
          <form
            className="space-y-4"
            onSubmit={async (e) => { e.preventDefault(); if (await savePw()) setPw({ currentPassword: '', newPassword: '' }) }}
          >
            <Field label="Current password" name="currentPassword" type="password" autoComplete="current-password"
              value={pw.currentPassword} error={pwState.fields?.currentPassword}
              onChange={(e) => { setPw({ ...pw, currentPassword: e.target.value }); resetPw() }} />
            <Field label="New password" name="newPassword" type="password" autoComplete="new-password"
              value={pw.newPassword} error={pwState.fields?.newPassword} hint="At least 6 characters"
              onChange={(e) => { setPw({ ...pw, newPassword: e.target.value }); resetPw() }} />
            <div className="flex items-center gap-3">
              <button type="submit" disabled={!pw.currentPassword || !pw.newPassword || pwState.busy} className={primaryCls}>
                {pwState.busy ? 'Changing…' : 'Change password'}
              </button>
              <Status state={pwState} done="Password changed" />
            </div>
          </form>
        </Group>
      )}

      <Group title="Delete account" text="Deletes your account, chats and images for good. This can’t be undone.">
        {!deleting ? (
          <button type="button" onClick={() => setDeleting(true)} className={quietCls}>Delete account…</button>
        ) : (
          <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); if (await remove()) onDeleted() }}>
            <Field
              label={google ? `Type your username (${user.username}) to confirm` : 'Enter your password to confirm'}
              name="confirm" autoFocus type={google ? 'text' : 'password'} autoComplete={google ? 'off' : 'current-password'}
              value={confirm} error={delState.fields?.confirm}
              onChange={(e) => { setConfirm(e.target.value); resetDel() }}
            />
            <div className="flex flex-wrap items-center gap-2.5">
              <button type="submit" disabled={!confirm || delState.busy} className={dangerCls}>{delState.busy ? 'Deleting…' : 'Delete account'}</button>
              <button type="button" onClick={() => { setDeleting(false); setConfirm(''); resetDel() }} className={quietCls}>Keep my account</button>
              <Status state={delState} />
            </div>
          </form>
        )}
      </Group>
    </div>
  )
}

function Choices({ label, options, value, onChange }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => (
        <label
          key={o.id}
          className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-2 text-[13.5px] has-focus-visible:ring-2 has-focus-visible:ring-[#8E7BBE] ${
            value === o.id
              ? 'border-[#1B1B1B] dark:border-[#E8E6E3] font-medium'
              : 'border-[#D8D1C4] dark:border-[#3C3F41] hover:bg-[#F1EDE6] dark:hover:bg-[#2A2A2C]'
          }`}
        >
          <input type="radio" name={label} className="sr-only" checked={value === o.id} onChange={(e) => onChange(o.id, e)} />
          {value === o.id && <Check size={14} strokeWidth={2.2} />}
          {o.label}
        </label>
      ))}
    </div>
  )
}

function Preferences({ onThemeChange }) {
  const { theme, language, skyTime } = usePreferences()
  return (
    <div className="space-y-6">
      <Group title="Appearance" text="System follows your device’s light or dark setting.">
        <Choices
          label="Appearance" value={theme} onChange={onThemeChange}
          options={[{ id: 'system', label: 'System' }, { id: 'light', label: 'Light' }, { id: 'dark', label: 'Dark' }]}
        />
      </Group>
      <Group title="Light mode sky" text="On the home page. It can follow the time of day, from sunrise up to sunset, or stay as you like it.">
        <Choices
          label="Light mode sky" value={skyTime} onChange={(id) => setPreference('skyTime', id)}
          options={[{ id: 'live', label: 'Follow the time' }, { id: 0.5, label: 'Always daytime' }, { id: 1, label: 'Always sunset' }]}
        />
      </Group>
      <Group title="Answer language" text="The language Lumine answers in, also used for dictation and reading aloud. Menus and buttons stay in English.">
        <Choices label="Answer language" value={language} onChange={(id) => setPreference('language', id)} options={LANGUAGES} />
      </Group>
    </div>
  )
}

function YourData({ onChatsDeleted }) {
  const [exp, download] = useAction(async () => {
    const data = await exportData()
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
    const day = new Date().toISOString().slice(0, 10)
    Object.assign(document.createElement('a'), { href: url, download: `lumine-export-${day}.json` }).click()
    setTimeout(() => URL.revokeObjectURL(url), 10000)
  })
  const [asking, setAsking] = useState(false)
  const [del, remove] = useAction(deleteAllChats)

  return (
    <div className="space-y-6">
      <Group title="Export" text="Download your profile, every chat and your image prompts as one JSON file.">
        <div className="flex items-center gap-3">
          <button type="button" disabled={exp.busy} onClick={download} className={quietCls}>{exp.busy ? 'Preparing…' : 'Export my data'}</button>
          <Status state={exp} done="Export downloaded" />
        </div>
      </Group>
      <Group title="Delete all chats" text="Deletes every chat, including pinned and archived ones. This can’t be undone. Images you generated stay in the Library.">
        <div className="flex flex-wrap items-center gap-2.5">
          {!asking ? (
            <button type="button" onClick={() => setAsking(true)} className={quietCls}>Delete all chats…</button>
          ) : (
            <>
              <button
                type="button" disabled={del.busy} className={dangerCls}
                onClick={async () => { if (await remove()) { setAsking(false); onChatsDeleted() } }}
              >
                {del.busy ? 'Deleting…' : 'Delete all chats'}
              </button>
              <button type="button" onClick={() => setAsking(false)} className={quietCls}>Keep them</button>
            </>
          )}
          <Status state={del} done="All chats deleted" />
        </div>
      </Group>
    </div>
  )
}

// the real limits, from Backend/src/middleware/rateLimit.middleware.js
const LIMITS = [['Questions', '15 a minute'], ['Images', '8 a minute'], ['Saved chats', 'No limit']]

const Plan = () => (
  <Group title="You’re on the free plan" text="It includes everything Lumine can do. There’s no paid plan yet, so there’s nothing to upgrade to.">
    <dl className="max-w-sm divide-y divide-[#E4DED2] dark:divide-[#2E3033] text-[14px]">
      {LIMITS.map(([k, v]) => (
        <div key={k} className="flex justify-between py-2.5"><dt className={muted}>{k}</dt><dd>{v}</dd></div>
      ))}
    </dl>
  </Group>
)

const Shortcuts = () => (
  <dl className="divide-y divide-[#E4DED2] dark:divide-[#2E3033] text-[14px]">
    {SHORTCUTS.map((s) => (
      <div key={s.label} className="flex items-center justify-between gap-4 py-2.5">
        <dt>{s.label}</dt>
        <dd className="flex shrink-0 gap-1">
          {s.keys.map((k) => (
            <kbd key={k} className="min-w-6 rounded-md border border-[#D8D1C4] dark:border-[#3C3F41] bg-[#F3F0EA] dark:bg-[#131314] px-1.5 py-0.5 text-center font-[inherit] text-[12px]">{k}</kbd>
          ))}
        </dd>
      </div>
    ))}
  </dl>
)

const INSTALL_STEPS = [
  ['Chrome or Edge on a computer', 'Click the install icon at the right end of the address bar. If it isn’t there, open the browser menu and look for “Install Lumine”.'],
  ['iPhone or iPad', 'In Safari, tap Share, then “Add to Home Screen”.'],
  ['Android', 'In Chrome, open the menu, then tap “Add to Home screen” or “Install app”.'],
  ['Safari on a Mac', 'Open the File menu, then choose “Add to Dock”.'],
]

function Install() {
  const status = useInstallStatus()
  if (status === 'installed') {
    return <Group title="Lumine is installed" text="Open it from your home screen, dock or Start menu like any other app." />
  }
  if (status === 'ready') {
    return (
      <Group title="Install Lumine" text="Opens in its own window, with its own icon. Nothing else changes: same account, same chats.">
        <button type="button" onClick={install} className={primaryCls}>Install Lumine</button>
      </Group>
    )
  }
  return (
    <Group title="Install Lumine" text="Your browser hasn’t offered a one-click install, so use its own menu:">
      <dl className="space-y-3.5 text-[14px]">
        {INSTALL_STEPS.map(([k, v]) => (
          <div key={k}><dt className="font-medium">{k}</dt><dd className={`mt-0.5 max-w-[60ch] leading-relaxed ${muted}`}>{v}</dd></div>
        ))}
      </dl>
    </Group>
  )
}

const HELP = [
  ['Where do answers come from?', 'An AI model writes them. When a question needs current information, it searches the web first and lists the pages it found under the answer, as sources. It can still be wrong, so check the sources for anything that matters.'],
  ['Does it remember what I asked earlier?', 'Within a chat, yes: it sees the last ten questions and answers. A new chat starts fresh.'],
  ['What does incognito do?', 'The chat isn’t saved to your account and disappears when you leave it or reload. Your questions still go to the AI model, and to web search when it’s used, to get an answer.'],
  ['How do I change the model?', 'Use the model name in the question box. Your choice is kept for next time in this browser.'],
  ['Can I talk instead of typing?', 'Yes, with the microphone in the question box. It works in Chrome, Edge and Safari. Pick the language under Preferences.'],
  ['An answer failed. What now?', 'Press Retry under the error. If the model is busy, wait a few seconds or switch to another one.'],
]

const Help = ({ onSection }) => (
  <div>
    <div className={`divide-y divide-[#E4DED2] dark:divide-[#2E3033] border-b ${rule}`}>
      {HELP.map(([q, a]) => (
        <details key={q} className="py-1">
          <summary className="cursor-pointer rounded-md py-2 text-[14.5px] font-medium marker:text-[#9B958C]">{q}</summary>
          <p className={`max-w-[62ch] pb-3 text-[14px] leading-relaxed ${muted}`}>{a}</p>
        </details>
      ))}
    </div>
    <p className={`mt-4 text-[13.5px] ${muted}`}>
      Something broken?{' '}
      <button type="button" onClick={() => onSection('report')} className="text-[#1B1B1B] dark:text-[#E8E6E3] underline underline-offset-3">Report a problem</button>
    </p>
  </div>
)

function Report() {
  const [message, setMessage] = useState('')
  const [state, send, reset] = useAction(() => sendReport({ message, page: window.location.pathname }))
  const problem = state.fields?.message
  if (state.done) {
    return (
      <Group title="Report sent" text="Thanks. It was saved with the page you were on and your browser version.">
        <button type="button" className={quietCls} onClick={() => { setMessage(''); reset() }}>Report another problem</button>
      </Group>
    )
  }
  return (
    <form onSubmit={(e) => { e.preventDefault(); send() }}>
      <label htmlFor="settings-report" className="mb-1.5 block text-[13px] font-medium">What went wrong?</label>
      <textarea
        id="settings-report" rows={6} maxLength={4000} value={message} aria-describedby="settings-report-note"
        onChange={(e) => { setMessage(e.target.value); reset() }} className={`${inputCls} resize-y leading-relaxed`}
      />
      <p id="settings-report-note" className={`mt-1.5 text-[12.5px] ${problem ? errorText : muted}`}>
        {problem || 'Say what you did and what happened. We also send the page address and your browser version, not your chats.'}
      </p>
      <div className="mt-4 flex items-center gap-3">
        <button type="submit" disabled={!message.trim() || state.busy} className={primaryCls}>{state.busy ? 'Sending…' : 'Send report'}</button>
        <Status state={state} />
      </div>
    </form>
  )
}

/**
 * Settings and help in one window. `section` is the open section's id, or null when closed.
 */
export default function SettingsDialog({
  section, onSection, onClose, user, onUser, onThemeChange, onChatsDeleted, onAccountDeleted,
}) {
  const ref = useRef(null)
  const open = !!section

  // a native <dialog>: focus stays inside, Esc closes it, focus goes back afterwards
  useEffect(() => {
    const el = ref.current
    if (open && !el.open) {
      el.showModal()
      el.querySelector('[aria-current]')?.focus() // not the scroll area, which Chrome would pick on phones
    }
    if (!open && el.open) el.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      aria-label="Settings"
      onClose={onClose}
      onMouseDown={(e) => { if (e.target === ref.current) onClose() }}
      className="settings-dialog m-auto h-[min(640px,92dvh)] max-h-none w-[min(820px,94vw)] max-w-none overflow-hidden rounded-2xl border border-[#E4DED2] dark:border-[#3C3F41] bg-white p-0 text-[#1B1B1B] shadow-[0_24px_70px_rgba(0,0,0,0.4)] dark:bg-[#1E1F20] dark:text-[#E8E6E3]"
    >
      {open && (
        <div className="flex h-full flex-col sm:flex-row">
          <nav
            aria-label="Settings sections"
            className={`hide-scrollbar flex shrink-0 gap-0.5 overflow-x-auto border-b ${rule} bg-[#F8F5EF] dark:bg-[#18181A] p-2 pr-14 sm:w-52 sm:flex-col sm:border-b-0 sm:border-r sm:p-3`}
          >
            {SECTIONS.map(({ id, label, icon: Icon }) => (
              <button
                key={id} type="button" onClick={() => onSection(id)} aria-current={section === id ? 'page' : undefined}
                className={`flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[14px] ${
                  section === id ? 'bg-[#EAE5DC] dark:bg-[#2A2A2D] font-medium' : `${muted} hover:bg-[#EFEAE1] dark:hover:bg-[#232326]`
                }`}
              >
                <Icon size={16} strokeWidth={1.8} className="shrink-0" /> {label}
              </button>
            ))}
          </nav>
          <div key={section} className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-7 sm:py-6">
            <h2 className="mb-5 pr-10 text-[20px] font-semibold tracking-[-0.01em]">{SECTIONS.find((s) => s.id === section)?.label}</h2>
            <div>
            {section === 'account' && <Account user={user} onUser={onUser} onDeleted={onAccountDeleted} />}
            {section === 'preferences' && <Preferences onThemeChange={onThemeChange} />}
            {section === 'data' && <YourData onChatsDeleted={onChatsDeleted} />}
            {section === 'plan' && <Plan />}
            {section === 'shortcuts' && <Shortcuts />}
            {section === 'install' && <Install />}
            {section === 'help' && <Help onSection={onSection} />}
            {section === 'report' && <Report />}
            </div>
          </div>
          <button
            type="button" onClick={onClose} aria-label="Close settings"
            className={`absolute right-2.5 top-2.5 inline-flex h-9 w-9 items-center justify-center rounded-lg ${muted} bg-[#F8F5EF] sm:bg-transparent dark:bg-[#18181A] sm:dark:bg-transparent hover:bg-[#EAE5DC] dark:hover:bg-[#2A2A2C]`}
          >
            <X size={18} strokeWidth={1.8} />
          </button>
        </div>
      )}
    </dialog>
  )
}
