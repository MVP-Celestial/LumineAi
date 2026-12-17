import React, { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useNavigate } from 'react-router-dom'
import {
  ChevronDown, ChevronRight, Ellipsis, ImageIcon, Library, Moon, Newspaper, PanelLeft, Plus, Search, Sun, TrendingUp, X,
} from 'lucide-react'
import ThreadList from './ThreadList'
import { BrandMark, Wordmark } from '../../shared/Brand'
import { MOD } from '../../settings/shortcuts'
import { NEWS_TABS } from '../../explore/constants'

const APP_NAME = 'Lumine'

const rowCls = (active) =>
  `flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-[14.5px] transition-colors ${
    active
      ? 'bg-[#EAE5DC] text-[#1B1B1B] dark:bg-[#26262A] dark:text-[#ECEAE5]'
      : 'text-[#3A3632] dark:text-[#D6D4D0] hover:bg-[#EAE5DC]/70 dark:hover:bg-[#232326]'
  }`

const iconBtn =
  'inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#6B6560] dark:text-[#9AA0A6] hover:bg-[#EAE5DC] dark:hover:bg-[#26262A] hover:text-[#1B1B1B] dark:hover:text-white transition-colors'

function Logo({ withName }) {
  return (
    <span className="flex items-center gap-2">
      <BrandMark size={28} />
      {withName && <Wordmark size={19} />}
    </span>
  )
}

/**
 * Lumine sidebar.
 * Open:      logo · search · collapse / New Chat, Library, Images, More / Sessions / profile.
 * Collapsed: a narrow icon rail with the same destinations.
 */
export default function Sidebar({
  open, onOpenChange, view, newsCategory,
  onNewChat,
  chats, currentChatId, onOpenChat, onUpdateChat, onDeleteChat,
  user, dark, onToggleTheme, profileMenu, guest = false, overSky = false,
}) {
  const navigate = useNavigate()
  const [hoverLogo, setHoverLogo] = useState(false)
  const [searching, setSearching] = useState(false)
  const [filter, setFilter] = useState('')
  const [more, setMore] = useState(null) // { top, left } of the More popover
  const moreRef = useRef(null)
  const searchRef = useRef(null)
  // sessions list expanded / collapsed (remembered in this browser)
  const [sessionsOpen, setSessionsOpen] = useState(() => localStorage.getItem('sidebar:sessions') !== 'closed')
  useEffect(() => { localStorage.setItem('sidebar:sessions', sessionsOpen ? 'open' : 'closed') }, [sessionsOpen])

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase()
    return q ? chats.filter((c) => c.title?.toLowerCase().includes(q)) : chats
  }, [chats, filter])

  const moreTriggerRef = useRef(null)
  const moreItemsRef = useRef([])
  const closeMore = (returnFocus = false) => {
    setMore(null)
    if (returnFocus) requestAnimationFrame(() => moreTriggerRef.current?.focus())
  }
  const openMore = (e) => {
    if (more) return closeMore(true)
    const el = e.currentTarget
    moreTriggerRef.current = el
    const r = el.getBoundingClientRect()
    // liquid-glass "edge" unfold: the menu covers the button and grows out of its edge
    const width = Math.max(224, Math.round(r.width))
    const height = 12 + 28 + NEWS_TABS.length * 38
    const left = Math.max(8, Math.min(r.left, window.innerWidth - width - 8))
    const top = Math.max(8, Math.min(r.top, window.innerHeight - height - 8))
    setMore({
      top, left, width, height,
      from: {
        top: Math.max(0, r.top - top),
        left: Math.max(0, r.left - left),
        right: Math.max(0, left + width - r.right),
        bottom: Math.max(0, top + height - r.bottom),
      },
    })
    requestAnimationFrame(() => moreItemsRef.current[0]?.focus({ preventScroll: true }))
  }

  useEffect(() => {
    if (!more) return
    const close = (e) => {
      if (e.type === 'keydown') {
        const items = moreItemsRef.current.filter(Boolean)
        const at = items.indexOf(document.activeElement)
        const move = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: items.length - 1 }[e.key]
        if (move !== undefined && items.length) { e.preventDefault(); items[(move + items.length) % items.length].focus(); return }
        if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); closeMore(true) }
        return
      }
      if (e.type === 'mousedown' && (moreRef.current?.contains(e.target) || e.target.closest('[data-more-trigger]'))) return
      setMore(null)
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', close)
    window.addEventListener('resize', close)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', close)
      window.removeEventListener('resize', close)
    }
  }, [more])

  const toggleSearch = () => {
    if (!open) onOpenChange(true)
    if (!searching) setSessionsOpen(true) // searching always shows the list
    setSearching((v) => !v)
    if (searching) setFilter('')
    else requestAnimationFrame(() => searchRef.current?.focus())
  }

  const NAV = [
    { id: 'chat', label: 'New Chat', icon: Plus, onClick: onNewChat },
    { id: 'library', label: 'Library', icon: Library, onClick: () => navigate('/library') },
    { id: 'images', label: 'Images', icon: ImageIcon, onClick: () => navigate('/images') },
    { id: 'finance', label: 'Finance', icon: TrendingUp, onClick: () => navigate('/finance') },
  ]

  return (
    <aside
      className={`relative z-20 hidden sm:flex h-full shrink-0 flex-col border-r transition-[width,background-color,border-color] duration-200 ${open ? 'w-64' : 'w-[60px]'} ${
        overSky && !open
          ? 'sky-rail border-transparent bg-transparent'
          : 'border-[#E4DED2] dark:border-[#232326] bg-[#F3F0EA] dark:bg-[#18181A]'
      }`}
      aria-label="Sidebar"
      data-tips={open ? undefined : 'right'}
    >
      {/* header */}
      {open ? (
        <div className="flex items-center justify-between px-4 pt-4 pb-3">
          <Logo withName />
          <div data-tips="bottom" className="flex items-center gap-0.5">
            <button type="button" onClick={toggleSearch} aria-label="Search sessions" data-tip="Search sessions" aria-pressed={searching} className={iconBtn}>
              <Search size={17} strokeWidth={1.8} />
            </button>
            <button type="button" onClick={() => onOpenChange(false)} aria-label="Collapse sidebar" data-tip="Collapse sidebar" className={iconBtn}>
              <PanelLeft size={17} strokeWidth={1.8} />
            </button>
          </div>
        </div>
      ) : (
        <div className="flex justify-center pt-4 pb-3">
          <button
            type="button"
            onClick={() => onOpenChange(true)}
            onMouseEnter={() => setHoverLogo(true)}
            onMouseLeave={() => setHoverLogo(false)}
            aria-label="Expand sidebar"
            data-tip="Expand sidebar"
            className={`${iconBtn} h-9 w-9`}
          >
            {hoverLogo ? <PanelLeft size={17} strokeWidth={1.8} /> : <Logo />}
          </button>
        </div>
      )}

      {/* primary nav */}
      <nav className={`flex flex-col gap-0.5 ${open ? 'px-2' : 'items-center px-1.5'}`}>
        {NAV.map(({ id, label, icon: Icon, onClick }) => (
          open ? (
            <button key={id} type="button" onClick={onClick} className={rowCls(view === id && id !== 'chat')}>
              <Icon size={18} strokeWidth={1.8} /> {label}
            </button>
          ) : (
            <button key={id} type="button" onClick={onClick} aria-label={label} data-tip={label} data-keys={id === 'chat' ? `${MOD} Shift O` : undefined} className={`${iconBtn} h-10 w-10 ${view === id && id !== 'chat' ? 'bg-[#EAE5DC] dark:bg-[#26262A] text-[#1B1B1B] dark:text-white' : ''}`}>
              <Icon size={18} strokeWidth={1.8} />
            </button>
          )
        ))}
        <button
          type="button"
          data-more-trigger
          onClick={openMore}
          aria-haspopup="menu"
          aria-expanded={!!more}
          aria-label="More"
          data-tip={open ? undefined : 'More'}
          className={open ? rowCls(view === 'discover' || !!more) : `${iconBtn} h-10 w-10 ${view === 'discover' ? 'bg-[#EAE5DC] dark:bg-[#26262A] text-[#1B1B1B] dark:text-white' : ''}`}
        >
          <Ellipsis size={18} strokeWidth={1.8} />
          {open && <>More<ChevronRight size={15} className="ml-auto text-[#9B958C]" /></>}
        </button>
      </nav>

      {/* sessions */}
      {open && !guest ? (
        <div className="mt-6 flex min-h-0 flex-1 flex-col px-2">
          <button
            type="button"
            onClick={() => setSessionsOpen((v) => !v)}
            aria-expanded={sessionsOpen}
            aria-controls="sidebar-sessions"
            className="mb-1 flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-[13px] text-[#6B6560] dark:text-[#80868B] transition-colors hover:bg-[#EAE5DC]/70 dark:hover:bg-[#232326] hover:text-[#1B1B1B] dark:hover:text-[#ECEAE5]"
          >
            Sessions
            <ChevronDown size={15} strokeWidth={1.8} className={`transition-transform duration-300 ${sessionsOpen ? '' : '-rotate-90'}`} />
          </button>

          {/* grid-rows 1fr -> 0fr animates the height; `inert` keeps hidden rows out of tab order */}
          <div
            id="sidebar-sessions"
            inert={!sessionsOpen}
            className={`grid min-h-0 transition-[grid-template-rows,opacity] duration-300 ease-out ${
              sessionsOpen ? 'flex-1 grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
            }`}
          >
          <div className="flex min-h-0 flex-col overflow-hidden">
          {searching && (
            <label className="mx-0.5 mb-2 flex items-center gap-2 rounded-lg border border-[#E4DED2] dark:border-[#2E3033] bg-white dark:bg-[#1E1F20] px-2.5 py-1.5">
              <Search size={14} className="shrink-0 text-[#9B958C]" />
              <input
                ref={searchRef}
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Escape') { setFilter(''); setSearching(false) } }}
                placeholder="Search sessions"
                className="w-full bg-transparent text-[13.5px] outline-none placeholder:text-[#9B958C]"
              />
              {filter && (
                <button type="button" onClick={() => setFilter('')} aria-label="Clear search" className="text-[#9B958C] hover:text-[#1B1B1B] dark:hover:text-white">
                  <X size={14} />
                </button>
              )}
            </label>
          )}
          {filter && !filtered.length ? (
            <p className="px-2.5 text-[13px] text-[#9B958C]">No sessions match “{filter}”.</p>
          ) : (
            <ThreadList
              chats={filtered}
              currentChatId={view === 'chat' ? currentChatId : null}
              onOpen={onOpenChat}
              onUpdate={onUpdateChat}
              onDelete={onDeleteChat}
            />
          )}
          </div>
          </div>
        </div>
      ) : (
        <div className="flex-1" />
      )}

      {/* footer: profile + theme */}
      <div className={`flex items-center border-t border-[#E4DED2] dark:border-[#232326] py-3 ${open ? 'gap-2.5 px-4' : 'flex-col gap-2 px-1.5'}`}>
        {!guest && profileMenu}
        {open && !guest && <span className="min-w-0 flex-1 truncate text-[14px] font-medium">{user?.name || user?.username || 'Guest'}</span>}
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
          data-tip={dark ? 'Light mode' : 'Dark mode'}
          aria-pressed={dark}
          className={iconBtn}
        >
          {dark ? <Sun size={16} strokeWidth={1.8} /> : <Moon size={16} strokeWidth={1.8} />}
        </button>
      </div>

      {/* More: news feeds, a liquid-glass dropdown that unfolds from the button's edge */}
      <AnimatePresence>
        {more && (() => {
          const inset = (f, r) => `inset(${f.top}px ${f.right}px ${f.bottom}px ${f.left}px round ${r}px)`
          const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
          const EASE = [0.2, 0.8, 0.2, 1]
          moreItemsRef.current = []
          return (
            <motion.div
              key="more"
              ref={moreRef}
              role="menu"
              aria-label="Discover"
              style={{ top: more.top, left: more.left, width: more.width, height: more.height }}
              initial={reduce ? false : { clipPath: inset(more.from, 10), opacity: 0.6 }}
              animate={{ clipPath: inset({ top: 0, right: 0, bottom: 0, left: 0 }, 16), opacity: 1, transition: { duration: reduce ? 0 : 0.25, ease: EASE } }}
              exit={reduce ? { opacity: 0, transition: { duration: 0 } } : { clipPath: inset(more.from, 10), opacity: 0, transition: { duration: 0.2, ease: [0.4, 0, 1, 1] } }}
              className="fixed z-50 overflow-hidden rounded-2xl border border-black/[0.08] bg-white/60 p-1.5 text-[#1B1B1B] shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_18px_44px_-14px_rgba(0,0,0,0.35)] backdrop-blur-2xl backdrop-saturate-[1.8] dark:border-white/[0.12] dark:bg-[rgba(36,36,40,0.55)] dark:text-[#ECEAE5] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.16),inset_0_0_0_0.5px_rgba(255,255,255,0.05),0_20px_48px_-14px_rgba(0,0,0,0.7)]"
            >
              <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/50 to-transparent dark:from-white/[0.07]" />
              <motion.div
                className="relative"
                style={{ transformOrigin: `${more.from.left}px ${more.from.top}px` }}
                initial={reduce ? false : { opacity: 0, scale: 0.92, filter: 'blur(3px)' }}
                animate={{ opacity: 1, scale: 1, filter: 'blur(0px)', transition: { duration: reduce ? 0 : 0.22, delay: reduce ? 0 : 0.04, ease: EASE } }}
                exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.9, filter: 'blur(2px)', transition: { duration: 0.24, ease: 'easeIn' } }}
              >
                <p className="flex h-7 items-center px-3 text-[11px] font-semibold uppercase tracking-wider text-[#9B958C] dark:text-white/40">Discover</p>
                {NEWS_TABS.map((t, i) => (
                  <button
                    key={t.id}
                    ref={(el) => { moreItemsRef.current[i] = el }}
                    type="button"
                    role="menuitem"
                    onClick={() => { setMore(null); navigate(`/discover?c=${t.id}`) }}
                    className="flex h-[38px] w-full items-center gap-3 rounded-[10px] px-3 text-left text-[14px] outline-none transition-colors hover:bg-black/[0.05] focus-visible:bg-black/[0.06] dark:hover:bg-white/[0.08] dark:focus-visible:bg-white/[0.1]"
                  >
                    <Newspaper size={15} strokeWidth={1.8} className="text-[#9B958C] dark:text-white/50" />
                    <span className="flex-1">{t.label}</span>
                    {view === 'discover' && newsCategory === t.id && <span className="h-1.5 w-1.5 rounded-full bg-[#FFB347]" />}
                  </button>
                ))}
              </motion.div>
            </motion.div>
          )
        })()}
      </AnimatePresence>
    </aside>
  )
}
