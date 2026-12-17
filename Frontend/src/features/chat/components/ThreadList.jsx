import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Archive, ArchiveRestore, ChevronRight, MoreHorizontal, Pencil, Pin, PinOff, Trash2 } from 'lucide-react'

const MENU_WIDTH = 200
const ITEM_H = 36
const PAD = 6
const SEP_H = 9
const EASE = [0.2, 0.8, 0.2, 1]
const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/**
 * Sidebar thread list with a per-thread "…" menu: pin, rename, archive, delete.
 * The menu is a liquid-glass dropdown (adapted from liquidglass.onemorethink.dev,
 * `over="center"`): the "…" button unfolds into the menu, which settles around it
 * with the button in its middle, and folds back into it on close.
 * Keys while open: arrows/Home/End move, Enter runs, P/R/A shortcuts, D jumps to
 * Delete, Esc closes and returns focus to the button.
 */
export default function ThreadList({ chats, currentChatId, onOpen, onUpdate, onDelete }) {
  const [menu, setMenu] = useState(null) // { id, top, left }
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [editing, setEditing] = useState(null) // { id, title }
  const [showArchived, setShowArchived] = useState(false)
  const menuRef = useRef(null)
  const skipSaveRef = useRef(false)

  const archived = chats.filter((c) => c.status === 'archived')
  const active = chats.filter((c) => c.status !== 'archived')
  const pinned = active.filter((c) => c.pinned)
  const recent = active.filter((c) => !c.pinned)
  const menuChat = menu && chats.find((c) => c._id === menu.id)

  const triggerRef = useRef(null)
  const itemsRef = useRef([])

  const closeMenu = (returnFocus = false) => {
    setMenu(null)
    setConfirmDelete(false)
    if (returnFocus) requestAnimationFrame(() => triggerRef.current?.focus())
  }

  const openMenu = (event, id, chat) => {
    if (menu?.id === id) return closeMenu(true)
    const el = event.currentTarget
    triggerRef.current = el
    const rect = el.getBoundingClientRect()
    const count = chat.status !== 'archived' ? 4 : 3
    const height = PAD * 2 + count * ITEM_H + SEP_H
    // fixed positioning so the scrolling list can't clip it; centred on the button
    const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2
    const left = Math.max(8, Math.min(cx - MENU_WIDTH / 2, window.innerWidth - MENU_WIDTH - 8))
    const top = Math.max(8, Math.min(cy - height / 2, window.innerHeight - height - 8))
    setConfirmDelete(false)
    setMenu({
      id, top, left, height,
      // the button's box relative to the menu: the glass starts (and ends) as this
      from: {
        top: rect.top - top,
        left: rect.left - left,
        right: left + MENU_WIDTH - rect.right,
        bottom: top + height - rect.bottom,
      },
    })
  }

  // focus the first item when the menu opens (keyboard users land inside it)
  useLayoutEffect(() => {
    if (menu) requestAnimationFrame(() => itemsRef.current.find(Boolean)?.focus({ preventScroll: true }))
  }, [menu?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const togglePin = (c) => { closeMenu(); onUpdate(c._id, { pinned: !c.pinned }) }
  const startRename = (c) => { closeMenu(); skipSaveRef.current = false; setEditing({ id: c._id, title: c.title }) }
  const toggleArchive = (c) => {
    closeMenu()
    onUpdate(c._id, c.status === 'archived' ? { status: 'active' } : { status: 'archived', pinned: false })
  }
  const remove = (c) => {
    if (!confirmDelete) return setConfirmDelete(true)
    closeMenu()
    onDelete(c._id)
  }

  const finishRename = () => {
    if (!editing) return
    const title = editing.title.trim()
    const original = chats.find((c) => c._id === editing.id)?.title
    if (!skipSaveRef.current && title && title !== original) onUpdate(editing.id, { title })
    setEditing(null)
  }

  useEffect(() => {
    if (!menu) return
    const onDown = (e) => {
      // the "…" button toggles the menu itself
      if (!menuRef.current?.contains(e.target) && !e.target.closest('[data-thread-menu-trigger]')) closeMenu()
    }
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); return closeMenu(true) }
      if (!menuChat || e.ctrlKey || e.metaKey || e.altKey) return
      const items = itemsRef.current.filter(Boolean)
      const at = items.indexOf(document.activeElement)
      const move = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: items.length - 1 }[e.key]
      if (move !== undefined && items.length) {
        e.preventDefault()
        items[(move + items.length) % items.length].focus()
        return
      }
      if (e.key === 'Tab') { e.preventDefault(); return closeMenu(true) }
      const key = e.key.toLowerCase()
      if (key === 'd') { e.preventDefault(); items[items.length - 1]?.focus(); return }
      const action = { p: menuChat.status !== 'archived' ? togglePin : null, r: startRename, a: toggleArchive }[key]
      if (action) {
        e.preventDefault()
        action(menuChat)
      }
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    const close = () => closeMenu()
    window.addEventListener('resize', close)
    window.addEventListener('scroll', close, true)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', close)
      window.removeEventListener('scroll', close, true)
    }
  })

  const renderRow = (c) => {
    const isCurrent = c._id === currentChatId
    const isMenuOpen = menu?.id === c._id

    if (editing?.id === c._id) {
      return (
        <input
          key={c._id}
          autoFocus
          value={editing.title}
          maxLength={160}
          aria-label="Thread name"
          onFocus={(e) => e.target.select()}
          onChange={(e) => setEditing({ id: c._id, title: e.target.value })}
          onBlur={finishRename}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
            if (e.key === 'Escape') { skipSaveRef.current = true; e.currentTarget.blur() }
          }}
          className="w-full rounded-lg border border-[#8E7BBE] bg-white dark:bg-[#1E1F20] px-3 py-1.5 text-[13px] outline-none"
        />
      )
    }

    return (
      <div
        key={c._id}
        className={`group flex items-center rounded-lg pr-1 transition-colors hover:bg-[#EFEAF6] dark:hover:bg-[#2A2438] ${isCurrent || isMenuOpen ? 'bg-[#EFEAF6] dark:bg-[#2A2438]' : ''}`}
      >
        <button
          type="button"
          onClick={() => onOpen(c)}
          title={c.title}
          aria-current={isCurrent ? 'page' : undefined}
          className={`min-w-0 flex-1 truncate px-3 py-2 text-left text-[13px] group-hover:text-[#423368] dark:group-hover:text-[#B7A9E0] ${isCurrent ? 'text-[#423368] dark:text-[#B7A9E0]' : 'text-[#6B6560] dark:text-[#B8B4AE]'}`}
        >
          {c.title}
        </button>

        <div className={`shrink-0 items-center group-hover:flex group-focus-within:flex [@media(hover:none)]:flex ${isMenuOpen ? 'flex' : 'hidden'}`}>
          {c.status !== 'archived' && (
            <button
              type="button"
              onClick={() => togglePin(c)}
              aria-label={c.pinned ? 'Unpin' : 'Pin'}
              data-tip={c.pinned ? 'Unpin' : 'Pin'}
              className="flex h-6 w-6 items-center justify-center rounded-md text-[#6B6560] dark:text-[#9AA0A6] hover:text-[#1B1B1B] dark:hover:text-white"
            >
              {c.pinned ? <PinOff size={14} strokeWidth={1.8} /> : <Pin size={14} strokeWidth={1.8} />}
            </button>
          )}
          <button
            type="button"
            data-thread-menu-trigger
            onClick={(e) => openMenu(e, c._id, c)}
            aria-haspopup="menu"
            aria-expanded={isMenuOpen}
            aria-label="Thread options"
            data-tip="Options"
            className="flex h-6 w-6 items-center justify-center rounded-md text-[#6B6560] dark:text-[#9AA0A6] hover:text-[#1B1B1B] dark:hover:text-white"
          >
            <MoreHorizontal size={16} strokeWidth={2} />
          </button>
        </div>
      </div>
    )
  }

  const heading = (text) => (
    <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-[#9B958C] dark:text-[#6B6560]">{text}</p>
  )

  const itemCls =
    'relative flex h-9 w-full items-center gap-3 rounded-[10px] px-3 text-left text-[13.5px] outline-none transition-colors hover:bg-black/[0.05] focus-visible:bg-black/[0.06] dark:hover:bg-white/[0.08] dark:focus-visible:bg-white/[0.1]'
  const keyHint = (k) => <span className="ml-auto text-[11px] text-[#9B958C] dark:text-white/40">{k}</span>
  const inset = (f, r) => `inset(${f.top}px ${f.right}px ${f.bottom}px ${f.left}px round ${r}px)`
  const reduce = typeof window !== 'undefined' && reducedMotion()
  let idx = 0
  const itemRef = () => { const i = idx++; return (el) => { itemsRef.current[i] = el } }
  itemsRef.current = []

  return (
    <div className="hide-scrollbar w-full flex-1 overflow-y-auto space-y-0.5">
      {!active.length && <p className="px-2 text-[12px] text-[#9B958C]">No previous chats yet.</p>}
      {pinned.length > 0 && <>{heading('Pinned')}{pinned.map(renderRow)}</>}
      {recent.length > 0 && <>{pinned.length > 0 && heading('Recent')}{recent.map(renderRow)}</>}

      {archived.length > 0 && (
        <>
          <button
            type="button"
            onClick={() => setShowArchived((v) => !v)}
            aria-expanded={showArchived}
            className="mt-3 flex w-full items-center gap-1.5 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#9B958C] dark:text-[#6B6560] hover:text-[#6B6560] dark:hover:text-[#9AA0A6]"
          >
            <ChevronRight size={12} className={`transition-transform ${showArchived ? 'rotate-90' : ''}`} />
            Archived ({archived.length})
          </button>
          {showArchived && archived.map(renderRow)}
        </>
      )}

      <AnimatePresence>
        {menuChat && (
          <motion.div
            key={menu.id}
            ref={menuRef}
            role="menu"
            aria-label="Thread options"
            style={{ top: menu.top, left: menu.left, width: MENU_WIDTH, height: menu.height }}
            // the glass grows out of the "…" button and folds back into it
            initial={reduce ? false : { clipPath: inset(menu.from, 8), opacity: 0.6 }}
            animate={{ clipPath: inset({ top: 0, right: 0, bottom: 0, left: 0 }, 16), opacity: 1, transition: { duration: reduce ? 0 : 0.25, ease: EASE } }}
            exit={reduce ? { opacity: 0, transition: { duration: 0 } } : { clipPath: inset(menu.from, 8), opacity: 0, transition: { duration: 0.2, ease: [0.4, 0, 1, 1] } }}
            className="fixed z-50 overflow-hidden rounded-2xl border border-black/[0.08] bg-white/60 p-1.5 text-[#1B1B1B] shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_18px_44px_-14px_rgba(0,0,0,0.35)] backdrop-blur-2xl backdrop-saturate-[1.8] dark:border-white/[0.12] dark:bg-[rgba(36,36,40,0.55)] dark:text-[#ECEAE5] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.16),inset_0_0_0_0.5px_rgba(255,255,255,0.05),0_20px_48px_-14px_rgba(0,0,0,0.7)]"
          >
            {/* specular sheen across the top of the glass */}
            <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/50 to-transparent dark:from-white/[0.07]" />
            {/* the contents shrink with the glass and fade */}
            <motion.div
              className="relative"
              initial={reduce ? false : { opacity: 0, scale: 0.92, filter: 'blur(3px)' }}
              animate={{ opacity: 1, scale: 1, filter: 'blur(0px)', transition: { duration: reduce ? 0 : 0.22, delay: reduce ? 0 : 0.04, ease: EASE } }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.9, filter: 'blur(2px)', transition: { duration: 0.24, ease: 'easeIn' } }}
              style={{ transformOrigin: `${menu.from.left + (MENU_WIDTH - menu.from.left - menu.from.right) / 2}px ${menu.from.top + (menu.height - menu.from.top - menu.from.bottom) / 2}px` }}
            >
              {menuChat.status !== 'archived' && (
                <button ref={itemRef()} type="button" role="menuitem" onClick={() => togglePin(menuChat)} className={itemCls}>
                  {menuChat.pinned ? <PinOff size={15} /> : <Pin size={15} />}
                  {menuChat.pinned ? 'Unpin' : 'Pin'}
                  {keyHint('P')}
                </button>
              )}
              <button ref={itemRef()} type="button" role="menuitem" onClick={() => startRename(menuChat)} className={itemCls}>
                <Pencil size={15} /> Rename {keyHint('R')}
              </button>
              <button ref={itemRef()} type="button" role="menuitem" onClick={() => toggleArchive(menuChat)} className={itemCls}>
                {menuChat.status === 'archived' ? <ArchiveRestore size={15} /> : <Archive size={15} />}
                {menuChat.status === 'archived' ? 'Unarchive' : 'Archive'}
                {keyHint('A')}
              </button>
              <div role="separator" className="mx-2 my-1 h-px bg-black/[0.08] dark:bg-white/[0.1]" />
              <button
                ref={itemRef()}
                type="button"
                role="menuitem"
                onClick={() => remove(menuChat)}
                className={`${itemCls} text-[#D93036] hover:bg-[#E5484D]/10 focus-visible:bg-[#E5484D]/12 dark:text-[#FF8589] dark:hover:bg-[#E5484D]/15 dark:focus-visible:bg-[#E5484D]/18 ${confirmDelete ? 'bg-[#E5484D]/15 dark:bg-[#E5484D]/20' : ''}`}
              >
                <Trash2 size={15} /> {confirmDelete ? 'Click to confirm' : 'Delete'}
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
