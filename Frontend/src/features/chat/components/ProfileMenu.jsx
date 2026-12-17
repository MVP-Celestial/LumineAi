import React, { useEffect, useRef, useState } from 'react'
import {
  Settings,
  CircleArrowUp,
  Glasses,
  Moon,
  Sun,
  Monitor,
  Languages,
  CircleHelp,
  Download,
  LogOut,
  ChevronRight,
  ChevronLeft,
  Check,
  BookOpen,
  Keyboard,
  MessageSquareWarning,
  ShieldCheck,
} from 'lucide-react'

import { useNavigate } from 'react-router-dom'
import { LANGUAGES, setPreference, usePreferences } from '../../shared/preferences'
import { install, useInstallStatus } from '../../shared/install'
import { MOD } from '../../settings/shortcuts'

const itemCls =
  'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-[14px] text-[#1B1B1B] dark:text-[#E8E6E3] hover:bg-[#F1EDE6] dark:hover:bg-[#2A2A2C]'
const subCls = 'text-[12.5px] text-[#6B6560] dark:text-[#9AA0A6]'
const kbdCls = 'ml-auto hidden sm:inline text-[12px] text-[#9B958C] dark:text-[#80868B]'
const divider = <div className="my-1.5 h-px bg-[#E4DED2] dark:bg-[#3C3F41]" />

function MenuItem({ icon: Icon, label, sub, right, onClick }) {
  return (
    <button type="button" role="menuitem" onClick={onClick} className={itemCls}>
      <Icon size={17} strokeWidth={1.8} className="shrink-0 self-start mt-0.5" />
      <span className="flex-1 min-w-0">
        <span className="block">{label}</span>
        {sub && <span className={`block ${subCls}`}>{sub}</span>}
      </span>
      {right}
    </button>
  )
}

/**
 * Profile popover opened from the avatar at the bottom of the rail.
 * Props:
 *  - user           { name, username, email }
 *  - dark           current theme boolean
 *  - onThemeChange  ('system' | 'light' | 'dark', event) => void
 *  - onOpenSettings (section) => void  — opens the settings window (SettingsDialog)
 *  - incognito, onIncognitoChange
 *  - onSignOut      () => void
 *  - placement      'right' (collapsed rail) | 'top' (expanded sidebar) | 'bottom' (phone header)
 */
export default function ProfileMenu({
  user,
  dark,
  onThemeChange,
  onOpenSettings,
  incognito,
  onIncognitoChange,
  onSignOut,
  placement = 'right',
}) {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [view, setView] = useState('main') // main | appearance | language | help
  const { theme: themeMode, language } = usePreferences()
  const installStatus = useInstallStatus()
  const rootRef = useRef(null)

  const initial = (user?.name || user?.username || '?').charAt(0).toUpperCase()

  // close on outside click / Escape
  useEffect(() => {
    if (!open) return
    const onDown = (e) => { if (!rootRef.current?.contains(e.target)) setOpen(false) }
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  useEffect(() => { if (!open) setView('main') }, [open])

  const chooseLanguage = (id) => {
    setPreference('language', id)
    setView('main')
  }

  // leave the menu and open a section of the settings window
  const openSettings = (section) => { setOpen(false); onOpenSettings?.(section) }

  const appearanceLabel =
    themeMode === 'system' ? `System (${dark ? 'Dark' : 'Light'})` : themeMode === 'dark' ? 'Dark' : 'Light'

  const position =
    { top: 'bottom-[calc(100%+8px)] left-0', bottom: 'top-[calc(100%+8px)] right-0' }[placement] || 'bottom-0 left-[calc(100%+12px)]'

  const BackHeader = ({ title }) => (
    <button type="button" onClick={() => setView('main')} className={`${itemCls} font-semibold`}>
      <ChevronLeft size={17} strokeWidth={1.8} />
      {title}
    </button>
  )

  const Option = ({ selected, icon: Icon, label, onClick }) => (
    <button type="button" role="menuitemradio" aria-checked={selected} onClick={onClick} className={itemCls}>
      {Icon && <Icon size={17} strokeWidth={1.8} />}
      <span className="flex-1">{label}</span>
      {selected && <Check size={16} strokeWidth={2} className="text-[#423368] dark:text-[#B7A9E0]" />}
    </button>
  )

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Account menu"
        data-tip={placement === 'right' ? user?.name || user?.username || 'Account' : undefined}
        className={`w-8 h-8 rounded-full bg-[#423368] text-white text-[13px] font-semibold flex items-center justify-center ring-offset-2 ring-offset-[#FAF8F4] dark:ring-offset-[#131314] ${open ? 'ring-2 ring-[#8E7BBE]' : 'hover:ring-2 hover:ring-[#8E7BBE]/60'}`}
      >
        {initial}
      </button>

      {open && (
        <div
          role="menu"
          className={`absolute ${position} z-50 w-[300px] rounded-2xl border border-[#E4DED2] dark:border-[#3C3F41] bg-white dark:bg-[#1E1F20] p-1.5 shadow-[0_16px_40px_rgba(0,0,0,0.28)]`}
        >
          {view === 'main' && (
            <>
              <button type="button" className={`${itemCls} py-2.5`} onClick={() => openSettings('account')}>
                <span className="w-10 h-10 shrink-0 rounded-full bg-[#423368] text-white text-[15px] font-semibold flex items-center justify-center">
                  {initial}
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block truncate text-[15px] font-medium">{user?.username || user?.name || 'Guest'}</span>
                  <span className={`block truncate ${subCls}`}>{user?.email || ''}</span>
                </span>
                <ChevronRight size={16} className="text-[#9B958C]" />
              </button>

              {divider}
              <MenuItem icon={Settings} label="All settings" right={<span className={kbdCls}>{MOD}+Shift+,</span>} onClick={() => openSettings('account')} />
              <MenuItem icon={CircleArrowUp} label="Your plan" sub="Free" onClick={() => openSettings('plan')} />

              {divider}
              <MenuItem
                icon={Glasses}
                label="Incognito"
                onClick={() => onIncognitoChange?.(!incognito)}
                right={
                  <span className="ml-auto flex items-center gap-2.5">
                    <span className={kbdCls}>{MOD}+;</span>
                    <span
                      role="switch"
                      aria-checked={incognito}
                      className={`w-8 h-4.5 rounded-full p-0.5 flex items-center transition-colors ${incognito ? 'bg-[#423368] dark:bg-[#8E7BBE] justify-end' : 'bg-[#E4DED2] dark:bg-[#3C3F41] justify-start'}`}
                    >
                      <span className="w-3.5 h-3.5 rounded-full bg-white block" />
                    </span>
                  </span>
                }
              />
              <MenuItem
                icon={dark ? Moon : Sun}
                label="Appearance"
                sub={appearanceLabel}
                onClick={() => setView('appearance')}
                right={<ChevronRight size={16} className="text-[#9B958C]" />}
              />
              <MenuItem
                icon={Languages}
                label="Answer language"
                sub={LANGUAGES.find((l) => l.id === language)?.label}
                onClick={() => setView('language')}
                right={<ChevronRight size={16} className="text-[#9B958C]" />}
              />

              {divider}
              <MenuItem icon={CircleHelp} label="Help" onClick={() => setView('help')} right={<ChevronRight size={16} className="text-[#9B958C]" />} />
              {installStatus !== 'installed' && (
                <MenuItem
                  icon={Download}
                  label="Install app"
                  onClick={() => { if (installStatus === 'ready') { setOpen(false); install() } else openSettings('install') }}
                />
              )}

              {divider}
              <MenuItem icon={LogOut} label="Sign out" onClick={() => { setOpen(false); onSignOut?.() }} />
            </>
          )}

          {view === 'appearance' && (
            <>
              <BackHeader title="Appearance" />
              {divider}
              <Option icon={Monitor} label="System" selected={themeMode === 'system'} onClick={(e) => onThemeChange?.('system', e)} />
              <Option icon={Sun} label="Light" selected={themeMode === 'light'} onClick={(e) => onThemeChange?.('light', e)} />
              <Option icon={Moon} label="Dark" selected={themeMode === 'dark'} onClick={(e) => onThemeChange?.('dark', e)} />
            </>
          )}

          {view === 'language' && (
            <>
              <BackHeader title="Answer language" />
              {divider}
              {LANGUAGES.map((l) => (
                <Option key={l.id} label={l.label} selected={language === l.id} onClick={() => chooseLanguage(l.id)} />
              ))}
            </>
          )}

          {view === 'help' && (
            <>
              <BackHeader title="Help" />
              {divider}
              <MenuItem icon={BookOpen} label="Help center" onClick={() => openSettings('help')} />
              <MenuItem icon={Keyboard} label="Keyboard shortcuts" onClick={() => openSettings('shortcuts')} />
              <MenuItem icon={MessageSquareWarning} label="Report a problem" onClick={() => openSettings('report')} />
              <MenuItem icon={ShieldCheck} label="Privacy" onClick={() => navigate('/privacy')} />
            </>
          )}
        </div>
      )}
    </div>
  )
}
