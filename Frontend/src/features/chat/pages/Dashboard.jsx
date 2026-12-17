import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useSelector } from 'react-redux'
import { motion, AnimatePresence, LayoutGroup, MotionConfig } from 'framer-motion'
import StreamingMarkdown from '../components/StreamingMarkdown'
import Attachments from '../components/Attachments'
import MetalButton from '../components/MetalButton'
import FluidTips from '../../shared/FluidTips'
import { ACCEPT, addFiles, incognitoHistory, toUpload } from '../utils/attachments'
import { voiceColors } from '../utils/daylight'
import { MOD } from '../../settings/shortcuts'
import { useChat } from '../hooks/useChat'
import { getChats, getMessages, getModels, updateChat, deleteChat, setMessageFeedback } from '../service/chat.api'
import ResponseActions from '../components/ResponseActions'
import SourcesPanel from '../components/SourcesPanel'
import ThreadList from '../components/ThreadList'
import Orrery from '../components/Orrery'
import ModelPicker from '../components/ModelPicker'
import { useDispatch } from 'react-redux'
import { setCurrentChatId, setLoading, setError } from '../chat.slice'
import { Link, useNavigate, useLocation, useSearchParams } from 'react-router-dom'
import Sidebar from '../components/Sidebar'
import { Brand } from '../../shared/Brand'
import { resolveDark, setPreference, speechLang, useDark, usePreferences } from '../../shared/preferences'
import SkyClock from '../components/SkyClock'
import { useSkyClock } from '../hooks/useSkyClock'
import SettingsDialog from '../../settings/components/SettingsDialog'
import LibraryView from '../../explore/pages/LibraryView'
import ImagesView from '../../explore/pages/ImagesView'
import DiscoverView from '../../explore/pages/DiscoverView'
import FinanceView from '../../finance/pages/FinanceView'
import ProfileMenu from '../components/ProfileMenu'
import ThinkingIndicator from '../components/ThinkingIndicator'
import { getSocket } from '../service/chat.socket'
import SendOrb from '../components/SendOrb'
import { VoiceBeam, useMicrophone } from 'voice-glow'
import { useDictation, useReadAloud } from '../hooks/useSpeech'
import { logout } from '../../auth/service/auth.api'
import { setUser } from '../../auth/auth.slice'
import {
  Compass,
  MessagesSquare,
  History,
  FolderKanban,
  Share2,
  Database,
  Headphones,
  Settings2,
  Paperclip,
  ChevronDown,
  Plus,
  ArrowUp,
  PanelLeft,
  Sun,
  Moon,
  Globe,
  Volume2,
  VolumeX,
  Square,
  Glasses,
} from 'lucide-react'

// --- static content ---------------------------------------------------




// intro shimmer timing (ms) — visible, then fades out
const GLOW_VISIBLE_MS = 2200
const GLOW_FADE_MS = 600

// --- component ----------------------------------------------------------
// Requires Tailwind CSS (JIT / v3+, for arbitrary-value classes like bg-[#423368]).
// Requires `darkMode: 'class'` in tailwind.config.js for the dark: variants below
// to be driven by the toggle rather than the OS setting.
// Add Fraunces + Inter in your index.html <head>, or via @import in your global CSS:
// <link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,500&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">
// then reference them with font-['Fraunces'] / font-['Inter'] as used below, or wire
// them into tailwind.config.js under theme.extend.fontFamily.

// minimum time the thinking orb stays visible before the answer appears
const MIN_THINKING_MS = 2000

// Spring for the prompt -> thread morph (composer docking + prompt heading).
const MORPH_SPRING = { type: 'spring', stiffness: 380, damping: 34, mass: 0.8 }

const newPromptId = () => `user-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`

// shared style for the round/pill controls in the composer
const pillBase =
  'inline-flex h-10 shrink-0 items-center rounded-full text-[14px] text-[#3A3632] dark:text-[#D6D4D0] hover:bg-[#F1EDE6] dark:hover:bg-[#2B2B2D] transition-colors'

// files picked before signing in, kept like the question is (see `pendingAsk`)
let keptFiles = []

const Dashboard = () => {
  const chat = useChat()
  const dispatch = useDispatch()
  const { user } = useSelector((state) => state.auth)
  const { currentChatId, isLoading, error } = useSelector((state) => state.chat)

  const [query, setQuery] = useState('')
  const [attachOpen, setAttachOpen] = useState(false)
  const [files, setFiles] = useState([]) // attached to the question being written
  const [fileProblem, setFileProblem] = useState(null)
  const [messages, setMessages] = useState([])
  const [previousChats, setPreviousChats] = useState([])
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [incognito, setIncognito] = useState(false) // chats are answered but never saved
  const [settings, setSettings] = useState(null) // open section of the settings window
  const { language } = usePreferences()
  const navigate = useNavigate()
  // arrived from the sign-in warp: fade/zoom the app in out of the black
  const [emerge] = useState(() => !!window.history.state?.usr?.fromWarp)
  const guest = !user
  const hero = !messages.length // home screen; false once a thread is open
  const composerRef = useRef(null)
  const skyRef = useRef(null)
  // a question typed before signing in is kept and put back in the box afterwards
  useEffect(() => {
    if (!user) return
    const pending = sessionStorage.getItem('pendingAsk')
    if (pending) { sessionStorage.removeItem('pendingAsk'); setQuery(pending) }
    if (keptFiles.length) { setFiles(keptFiles); keptFiles = [] }
  }, [user])
  useEffect(() => {
    // play it once: a refresh shouldn't replay the entrance
    if (emerge) window.history.replaceState({ ...window.history.state, usr: null }, '')
  }, [emerge])
  const { pathname } = useLocation()
  const [searchParams] = useSearchParams()
  // which page the main area shows; the sidebar stays mounted across all of them
  const view = { '/library': 'library', '/images': 'images', '/discover': 'discover', '/finance': 'finance' }[pathname] || 'chat'

  const handleSignOut = async () => {
    try { await logout() } catch { /* clear local state regardless */ }
    dispatch(setUser(null))
    dispatch(setCurrentChatId(null))
    navigate('/login')
  }
  const [glowPhase, setGlowPhase] = useState('hidden') // 'in' | 'fading' | 'hidden'
  const dark = useDark()
  const skyClock = useSkyClock()
  const homeDateRef = useRef(null) // the date the planets show: the moon on the send button follows it
  const inputRef = useRef(null)
  // in-flight request: { id, controller } — used for stop, stale-response guards and the orb
  const requestRef = useRef(null)
  const [pendingRequestId, setPendingRequestId] = useState(null)
  // id the NEXT submitted prompt will get. An invisible copy of the draft text in
  // the composer shares this layoutId with the thread heading, so on submit the
  // text "lifts" out of the input and lands as the heading (FLIP).
  const [draftId, setDraftId] = useState(newPromptId)
  // extra server-side context for this thread (e.g. 'finance:IN' adds live market numbers)
  const [threadContext, setThreadContext] = useState(null)
  // which answer's sources are open in the right-hand panel (message id)
  const [sourcesFor, setSourcesFor] = useState(null)

  // --- voice: mic stream drives the glow, Web Speech API does the dictation ---
  const mic = useMicrophone()
  const dictation = useDictation({ onText: (text) => setQuery(text), lang: speechLang(language) })
  const readAloud = useReadAloud({ lang: speechLang(language) })
  const voiceActive = dictation.listening

  // Grow the prompt box to fit its text (up to 160px). Runs on every change to
  // the text, so dictated words resize it just like typed ones.
  useLayoutEffect(() => {
    const el = inputRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`
    if (voiceActive) el.scrollTop = el.scrollHeight // keep the newest words in view
  }, [query, sidebarOpen, voiceActive, hero])

  // The voice animation is dithered like the sky, in the colours of the sky that is out.
  const voicePalette = useMemo(() => voiceColors(dark ? null : skyClock.phase), [dark, skyClock.phase])

  const startVoice = async () => {
    if (!dictation.supported) return
    readAloud.stop()
    dictation.start(query)
    await mic.start() // only for the glow; dictation works even if this fails
  }
  const stopVoice = () => {
    dictation.stop()
    mic.stop()
  }
  // recognition ended by itself (silence / error): release the mic too
  useEffect(() => {
    if (!dictation.listening && mic.state === 'live') mic.stop()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dictation.listening])
  const scrollRef = useRef(null)
  const bottomRef = useRef(null)

  // Auto-scroll: on send, when the orb appears and when the answer arrives,
  // glide to the newest content (instant if the user prefers reduced motion).
  useEffect(() => {
    if (!messages.length) return
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    requestAnimationFrame(() => {
      bottomRef.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'end' })
    })
  }, [messages.length, pendingRequestId, error])
  const [models, setModels] = useState([])
  const [model, setModel] = useState(() => localStorage.getItem('model') || '')

  // Load the models the backend supports; fall back to its default if the
  // saved choice no longer exists.
  useEffect(() => {
    getModels()
      .then(({ models: list = [], defaultModel }) => {
        setModels(list)
        setModel((saved) => (list.some((m) => m.id === saved) ? saved : defaultModel || list[0]?.id || ''))
      })
      .catch(() => {
        // Server unreachable or outdated: fall back to the server's default model
        // (the server picks it when no model is sent).
        setModels([{ id: '', label: 'Default model' }])
        setModel('')
      })
  }, [])

  useEffect(() => { if (model) localStorage.setItem('model', model) }, [model])
  const fileInputRef = useRef(null)

  const attach = async (picked) => {
    if (!picked.length) return
    const result = await addFiles(files, picked)
    setFiles(result.files)
    setFileProblem(result.problem)
    inputRef.current?.focus()
  }
  const removeFile = (id) => {
    setFiles((cur) => cur.filter((f) => f.id !== id))
    setFileProblem(null)
    inputRef.current?.focus()
  }
  const handleFilesSelected = (event) => {
    attach([...event.target.files])
    event.target.value = '' // so the same file can be picked again
  }

  // the menu closes on a click elsewhere or Escape
  const attachRef = useRef(null)
  useEffect(() => {
    if (!attachOpen) return
    const close = (e) => {
      if (e.type === 'keydown' ? e.key === 'Escape' : !attachRef.current?.contains(e.target)) setAttachOpen(false)
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', close)
    }
  }, [attachOpen])

  // Not every model can look at pictures and PDFs. One that can answers instead.
  const currentModel = models.find((m) => m.id === model)
  const standInFor = (list) => (list?.some((f) => f.kind !== 'text') && currentModel?.vision === false
    ? models.find((m) => m.vision) : undefined)
  const standIn = standInFor(files)

  useEffect(() => {
    chat.initializeSocketConnection?.()
    // abort any in-flight request when leaving the dashboard
    return () => requestRef.current?.controller.abort()
  }, [])

  // Cancel the in-flight request (stop button, new thread, switching threads).
  const cancelPending = () => {
    if (!requestRef.current) return
    requestRef.current.controller.abort()
    requestRef.current = null
    setPendingRequestId(null)
    dispatch(setLoading(false))
  }

  useEffect(() => {
    getChats()
      .then((data) => setPreviousChats(data.chats || []))
      .catch(() => setPreviousChats([]))
  }, [])

  const openPreviousChat = async (chatItem) => {
    setThreadContext(null)
    setIncognito(false) // a saved chat stays saved
    if (view !== 'chat') navigate('/')
    setSourcesFor(null)
    readAloud.stop()
    cancelPending()
    try {
      const data = await getMessages(chatItem._id)
      setMessages((data.messages || []).map((message) => ({
        id: message._id,
        sender: message.sender === 'assistant' ? 'assistant' : 'user',
        content: message.content,
        files: (message.attachments || []).map((a) => ({ id: a._id, name: a.name, kind: a.kind, size: a.size })),
        citations: message.citations || [],
        feedback: message.feedback ?? null,
      })))
      dispatch(setCurrentChatId(chatItem._id))
    } catch {
      // Leave the current conversation visible if history loading fails.
    }
  }

  // pin / rename / archive: update the list right away, undo if the server rejects it
  const handleUpdateChat = async (id, updates) => {
    const before = previousChats.find((c) => c._id === id)
    const apply = (patch) => setPreviousChats((cur) => cur.map((c) => (c._id === id ? { ...c, ...patch } : c)))
    apply(updates)
    try {
      await updateChat(id, updates)
    } catch (err) {
      apply(Object.fromEntries(Object.keys(updates).map((k) => [k, before?.[k]])))
      dispatch(setError(err.response?.data?.message || 'Unable to update thread'))
    }
  }

  const handleDeleteChat = async (id) => {
    try {
      await deleteChat(id)
      setPreviousChats((cur) => cur.filter((c) => c._id !== id))
      if (id === currentChatId) startNewThread()
    } catch (err) {
      dispatch(setError(err.response?.data?.message || 'Unable to delete thread'))
    }
  }

  const startNewThread = () => {
    setThreadContext(null)
    if (view !== 'chat') navigate('/')
    setSourcesFor(null)
    readAloud.stop()
    cancelPending()
    setMessages([])
    setQuery('')
    setFiles([])
    setFileProblem(null)
    dispatch(setCurrentChatId(null))
    playIntroGlow()
  }

  // Incognito and normal chats never mix: switching starts a fresh one.
  const changeIncognito = (next) => {
    if (next === incognito) return
    setIncognito(next)
    if (messages.length || view !== 'chat') startNewThread()
  }

  // plays the shimmering gradient border once: on dashboard mount, and again
  // whenever a new chat/thread is started, or the theme is toggled
  const glowTimersRef = useRef([])
  const playIntroGlow = () => {
    glowTimersRef.current.forEach(clearTimeout)
    setGlowPhase('in')
    const fadeTimer = setTimeout(() => setGlowPhase('fading'), GLOW_VISIBLE_MS)
    const hideTimer = setTimeout(() => setGlowPhase('hidden'), GLOW_VISIBLE_MS + GLOW_FADE_MS)
    glowTimersRef.current = [fadeTimer, hideTimer]
  }

  useEffect(() => {
    playIntroGlow()
    return () => glowTimersRef.current.forEach(clearTimeout)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])


  const handleSubmit = async (e, override) => {
    e?.preventDefault?.()
    const trimmed = (override?.text ?? query).trim()
    const context = override ? override.context ?? null : threadContext
    // `fresh`: asked from another page, so it must not join the thread that was open before
    const chatId = override?.fresh ? null : currentChatId
    const earlier = override?.fresh ? [] : messages
    const sending = override ? override.files ?? [] : files
    if ((!trimmed && !sending.length) || isLoading) return
    if (guest) {
      sessionStorage.setItem('pendingAsk', trimmed)
      keptFiles = sending
      navigate('/login', { state: { reason: 'ask' } })
      return
    }
    if (voiceActive) stopVoice()

    const promptId = draftId
    setMessages((current) => [...current, { id: promptId, sender: 'user', content: trimmed, files: sending }])
    setQuery('')
    if (!override) setFiles([])
    setFileProblem(null)
    setDraftId(newPromptId())

    const startedAt = Date.now()
    const requestId = `req-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    const controller = new AbortController()
    requestRef.current = { id: requestId, controller }
    setPendingRequestId(requestId)

    try {
      const data = await chat.handleSendMessage(trimmed, incognito ? null : chatId, {
        model: standInFor(sending)?.id || model || undefined,
        language,
        files: sending.length ? toUpload(sending) : undefined,
        // an incognito chat exists only here, so the server is sent what was said so far
        ...(incognito && {
          incognito: true,
          history: incognitoHistory(earlier, sending),
        }),
        context: context || undefined,
        socketId: getSocket()?.id,
        requestId,
        signal: controller.signal,
      })
      // Keep the thinking orb on screen for at least MIN_THINKING_MS,
      // even when the answer comes back faster.
      const remaining = MIN_THINKING_MS - (Date.now() - startedAt)
      if (remaining > 0) await new Promise((r) => setTimeout(r, remaining))
      // a newer request / thread switch superseded this one: drop the response
      if (requestRef.current?.id !== requestId) return
      if (data.chat) setPreviousChats((current) => [data.chat, ...current.filter((item) => item._id !== data.chat._id)])
      setMessages((current) => [...current, {
        id: data.aiMsg._id || `assistant-${Date.now()}`,
        sender: 'assistant',
        content: data.aiMsg.content,
        citations: data.aiMsg.citations || [],
        feedback: null,
        unsaved: incognito, // no feedback buttons: there is nothing on the server to rate
        streaming: true, // reveal progressively; cleared by onStreamDone
      }])
    } catch {
      // Errors are stored in Redux by the hook; cancellations are silent.
      // Either way the user's message stays visible.
    } finally {
      if (requestRef.current?.id === requestId) {
        requestRef.current = null
        setPendingRequestId(null)
      }
    }
  }

  // ---- streaming hooks -------------------------------------------------------
  // To plug in a real token stream: add the assistant message with
  // { content: '', streaming: true }, then append each delta with
  // appendToMessage(id, delta). StreamingMarkdown chases the growing text.
  // eslint-disable-next-line no-unused-vars
  const appendToMessage = (id, delta) =>
    setMessages((cur) => cur.map((m) => (m.id === id ? { ...m, content: m.content + delta } : m)))

  // like / dislike: update immediately, roll back if the server rejects it
  const handleFeedback = async (id, feedback) => {
    const before = messages.find((m) => m.id === id)?.feedback ?? null
    const apply = (value) => setMessages((cur) => cur.map((m) => (m.id === id ? { ...m, feedback: value } : m)))
    apply(feedback)
    try {
      await setMessageFeedback(id, feedback)
    } catch {
      apply(before)
    }
  }

  // the shimmering border belongs to threads; on the home screen the sun lights the box
  const showGlow = !hero && glowPhase !== 'hidden'
  const toggleSources = (id) => setSourcesFor((cur) => (cur === id ? null : id))
  const sourcesMessage = sourcesFor && messages.find((m) => m.id === sourcesFor)

  const onStreamDone = (id) =>
    setMessages((cur) => cur.map((m) => (m.id === id ? { ...m, streaming: false } : m)))

  // Follow the answer while it streams, but only if the reader is already near
  // the bottom (don't yank them back if they scrolled up to re-read).
  const stickToBottom = () => {
    const el = scrollRef.current
    if (el && el.scrollHeight - el.scrollTop - el.clientHeight < 140) el.scrollTop = el.scrollHeight
  }

  // A question asked on the Finance page arrives as router state: start a fresh
  // thread with it (and keep its market context for follow-ups in that thread).
  const location = useLocation()
  const handledAskRef = useRef(null)
  useEffect(() => {
    const ask = location.state?.ask
    if (view !== 'chat' || !ask?.text || handledAskRef.current === location.key) return
    handledAskRef.current = location.key
    navigate('.', { replace: true, state: null }) // don't resend on refresh
    startNewThread()
    setThreadContext(ask.context || null)
    handleSubmit(null, { ...ask, fresh: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key, view])

  // Resend the last unanswered prompt (after an error).
  const retryLast = () => {
    const last = messages.at(-1)
    if (last?.sender !== 'user' || isLoading) return
    setMessages((cur) => cur.slice(0, -1))
    dispatch(setError(null))
    handleSubmit(null, { text: last.content, files: last.files, context: threadContext })
  }


  const orreryRef = useRef(null)
  const headingRef = useRef(null) // the mode being flown to, while the page still shows the other
  useEffect(() => { headingRef.current = null }, [dark])
  const toggleTheme = (event) => changeTheme(headingRef.current ?? dark ? 'light' : 'dark', event)

  // theme: 'system' | 'light' | 'dark'. Saved in this browser.
  const changeTheme = (theme, event) => {
    const next = resolveDark(theme)
    // Home screen: fly from the clouds to the solar system, or back. The page
    // changes colours partway; until then `headingRef` knows where we're going,
    // so a second click turns round instead of being lost.
    const apply = () => {
      headingRef.current = null
      setPreference('theme', theme)
    }
    if (next !== (headingRef.current ?? dark) && orreryRef.current?.travel(next, next === dark ? null : apply)) {
      headingRef.current = next
      if (next === dark) apply()
      return
    }
    if (next === dark) { // e.g. "dark" -> "system" on a dark device: nothing to animate
      setPreference('theme', theme)
      return
    }

    // Reduced motion, or a browser without support (Firefox, older Safari):
    // just flip the theme instantly, no circle.
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (!document.startViewTransition || reduceMotion) {
      setPreference('theme', theme)
      playIntroGlow()
      return
    }

    // Origin point: center of whichever toggle button was clicked
    // (there are two — the rail button and the small-screen header button).
    const rect = event.currentTarget.getBoundingClientRect()
    const x = rect.left + rect.width / 2
    const y = rect.top + rect.height / 2
    const endRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    )

    // Stop every ordinary CSS transition (color fades, hover states) from
    // running underneath the reveal — they'd otherwise repaint in parallel
    // with the clip-path animation and cause stutter.
    document.documentElement.classList.add('vt-active')

    const transition = document.startViewTransition(() => {
      // flushSync forces React to commit this state update synchronously,
      // so the DOM is already updated by the time the transition snapshots
      // the "new" state. Without it the reveal can flicker or no-op.
      flushSync(() => setPreference('theme', theme))
    })

    transition.ready.then(() => {
      document.documentElement.animate(
        {
          clipPath: [
            `circle(0px at ${x}px ${y}px)`,
            `circle(${endRadius}px at ${x}px ${y}px)`,
          ],
        },
        {
          duration: 600,
          easing: 'cubic-bezier(.16,1,.3,1)', // ease-out-expo: quick start, glides to a stop
          pseudoElement: '::view-transition-new(root)',
        }
      )
    })

    // Re-enable transitions and replay the shimmer only once the circle is
    // fully done, so the two never compete for paint time at once.
    transition.finished.then(() => {
      document.documentElement.classList.remove('vt-active')
      playIntroGlow()
    })
  }

  // ---- keyboard shortcuts (listed in settings/shortcuts.js) ----
  const shortcutsRef = useRef(null)
  shortcutsRef.current = (e) => {
    if (document.querySelector('dialog[open]')) return
    const mod = e.ctrlKey || e.metaKey
    const run = (fn) => { e.preventDefault(); fn() }
    if (!mod && !e.altKey && e.key === '/' && !e.target.closest?.('input, textarea, select, [contenteditable]')) {
      return run(() => inputRef.current?.focus())
    }
    if (!mod) return
    if (e.shiftKey && e.code === 'KeyO') return run(() => { startNewThread(); requestAnimationFrame(() => inputRef.current?.focus()) })
    if (!e.shiftKey && !e.altKey && e.key.toLowerCase() === 'u' && view === 'chat') return run(() => fileInputRef.current?.click())
    if (guest) return
    if (e.shiftKey && e.code === 'Comma') return run(() => setSettings('account'))
    if (e.key === ';') return run(() => changeIncognito(!incognito))
    if (e.key === '/') return run(() => setSettings('shortcuts'))
  }
  useEffect(() => {
    const onKey = (e) => shortcutsRef.current(e)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const profileMenu = (placement) => (
    <ProfileMenu
      user={user}
      dark={dark}
      onThemeChange={changeTheme}
      onOpenSettings={setSettings}
      incognito={incognito}
      onIncognitoChange={changeIncognito}
      onSignOut={handleSignOut}
      placement={placement}
    />
  )

  return (
    <div className={`${dark ? 'dark' : ''} ${emerge ? 'app-emerge' : ''}`}>
      <div data-evening={!dark && skyClock.evening ? '' : undefined} className="relative isolate flex h-screen overflow-hidden bg-[#FAF8F4] dark:bg-[#131314] text-[#1B1B1B] dark:text-[#E8E6E3] font-['Inter']">
        <style>{`
          @keyframes appEmerge {
            from { opacity: 0; transform: scale(1.06); filter: blur(10px) brightness(1.6); }
            to   { opacity: 1; transform: none; filter: none; }
          }
          .app-emerge { animation: appEmerge .8s cubic-bezier(.2,.8,.2,1); background: #000; }
          @media (prefers-reduced-motion: reduce) { .app-emerge { animation: none } }
          @keyframes caretBlink { 0%, 100% { opacity: .55 } 50% { opacity: 0 } }
          .is-streaming > :last-child::after {
            content: ''; display: inline-block; width: .45em; height: 1.05em;
            margin-left: 2px; vertical-align: -0.15em; border-radius: 2px;
            background: currentColor; animation: caretBlink 1s steps(2) infinite;
          }
          @media (prefers-reduced-motion: reduce) { .is-streaming > :last-child::after { animation: none } }
          @keyframes shimmerMove {
            0% { transform: translateX(0%); }
            100% { transform: translateX(-66.6667%); }
          }
          .hide-scrollbar { scrollbar-width: none; -ms-overflow-style: none; }
          .hide-scrollbar::-webkit-scrollbar { display: none; }
          .chat-markdown p { margin: 0 0 0.75rem; }
          .chat-markdown p:last-child { margin-bottom: 0; }
          .chat-markdown ul { list-style: disc; margin: 0.5rem 0 0.75rem 1.25rem; }
          .chat-markdown ol { list-style: decimal; margin: 0.5rem 0 0.75rem 1.25rem; }
          .chat-markdown h1, .chat-markdown h2, .chat-markdown h3 { font-weight: 600; margin: 0.75rem 0 0.35rem; }
          .chat-markdown code { background: rgba(127, 127, 127, 0.16); border-radius: 0.25rem; padding: 0.1rem 0.25rem; }
          .chat-markdown pre { overflow-x: auto; background: rgba(127, 127, 127, 0.12); border-radius: 0.5rem; padding: 0.75rem; margin: 0.75rem 0; }
          .chat-markdown pre code { background: transparent; padding: 0; }

          ::view-transition-old(root),
          ::view-transition-new(root) {
            animation: none;
            mix-blend-mode: normal;
          }
          ::view-transition-old(root) { z-index: 1; }
          ::view-transition-new(root) { z-index: 2; }

          /* While a theme view-transition is running, kill every ordinary CSS
             transition (color fades, hover states, etc.) so nothing else is
             competing with the clip-path reveal for paint time. */
          html.vt-active *,
          html.vt-active *::before,
          html.vt-active *::after {
            transition: none !important;
          }
        `}</style>

        <Sidebar
          guest={guest}
          overSky={view === 'chat' && hero}
          open={sidebarOpen}
          onOpenChange={setSidebarOpen}
          view={view}
          newsCategory={searchParams.get('c') || 'top'}
          onNewChat={startNewThread}
          chats={previousChats}
          currentChatId={currentChatId}
          onOpenChat={openPreviousChat}
          onUpdateChat={handleUpdateChat}
          onDeleteChat={handleDeleteChat}
          user={user}
          dark={dark}
          onToggleTheme={toggleTheme}
          profileMenu={profileMenu(sidebarOpen ? 'top' : 'right')}
        />

        <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
          {view === 'library' && <LibraryView />}
          {view === 'images' && <ImagesView />}
          {view === 'discover' && <DiscoverView />}
          {view === 'finance' && (
            <FinanceView onAsk={(text, context) => navigate('/', { state: { ask: { text, context } } })} />
          )}
          {view === 'chat' && (
          <>
          {/* top bar */}
          <header className="relative z-20 shrink-0 flex flex-wrap items-center justify-end gap-2 px-4 sm:px-8 py-2">
            {hero && <Brand size={18} className="sky-ink sm:hidden" />}
            {incognito && (
              <p role="status" className="composer-smoked order-last flex w-full items-center gap-2 rounded-lg py-2 pl-3 pr-2 text-[13px] sm:order-none sm:w-auto">
                <Glasses size={16} strokeWidth={1.8} className="shrink-0" />
                <span className="flex-1">Incognito. This chat won’t be saved.</span>
                <button type="button" onClick={() => changeIncognito(false)} className="rounded-md px-1.5 py-0.5 underline underline-offset-3 hover:no-underline">Turn off</button>
              </p>
            )}
            <div className="ml-auto flex items-center gap-2.5">
              {guest && (
                <>
                  <button
                    type="button"
                    onClick={() => navigate('/login')}
                    className={`rounded-lg border border-black/20 dark:border-white/20 px-3.5 py-2 text-[13px] font-medium transition-colors dark:bg-transparent dark:hover:bg-white/10 ${hero ? 'bg-white/75 hover:bg-white' : 'hover:bg-black/[0.06]'}`}
                  >
                    Log in
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/register')}
                    className="rounded-lg bg-[#1B1B1B] px-3.5 py-2 text-[13px] font-medium text-white transition-colors hover:bg-[#333] dark:bg-[#E8E6E3] dark:text-[#131314] dark:hover:bg-white"
                  >
                    Sign up
                  </button>
                </>
              )}
              {/* small-screen theme toggle, since the rail is hidden below sm */}
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
                aria-pressed={dark}
                className="sm:hidden inline-flex items-center justify-center w-9 h-9 border border-[#E4DED2] dark:border-[#3C3F41] bg-white dark:bg-[#1E1F20] rounded-lg text-[#6B6560] dark:text-[#9AA0A6]"
              >
                {dark ? <Sun size={16} strokeWidth={1.8} /> : <Moon size={16} strokeWidth={1.8} />}
              </button>
              <button
                type="button"
                onClick={startNewThread}
                className={`${hero ? 'hidden' : 'sm:hidden inline-flex'} items-center gap-1.5 border-none bg-[#1B1B1B] dark:bg-[#E8E6E3] hover:bg-[#423368] dark:hover:bg-[#8E7BBE] text-white dark:text-[#131314] rounded-lg px-3.5 py-2 text-[13px] font-medium`}
              >
                <Plus size={14} strokeWidth={1.8} />
                New thread
              </button>
              {/* the sidebar, and the account menu in it, is hidden on phones */}
              {!guest && <div className="sm:hidden">{profileMenu('bottom')}</div>}
            </div>
          </header>

          {/* hero <-> thread. Shared-layout (FLIP) transition: the composer keeps
              layoutId="chat-input-box" and springs from the centre to the bottom
              dock; the submitted prompt flies from the input into the heading. */}
          <MotionConfig reducedMotion="user">
          <LayoutGroup>
          <main
            ref={skyRef}
            className={`relative min-h-0 flex-1 overflow-hidden flex flex-col items-center px-5 pb-3 pt-1 ${
              hero ? 'justify-center cursor-grab touch-none select-none' : 'justify-start'
            }`}
          >
            {hero && <h1 className="sr-only">Lumine</h1>}

            {messages.length > 0 && (
              <motion.div
                ref={scrollRef}
                key="thread"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.25 }}
                style={{ overflowAnchor: 'none' }}
                className="hide-scrollbar w-full max-w-170 min-h-0 flex-1 overflow-y-auto pt-8 pb-6 mb-4"
              >
                {messages.map((message, i) => (
                  message.sender === 'user' ? (
                    <React.Fragment key={message.id}>
                    <Attachments files={message.files} className={`justify-end ${i > 0 ? 'mt-10' : ''}`} />
                    {message.content && <motion.h2
                      layoutId={`prompt-${message.id}`}
                      layout="position"
                      transition={MORPH_SPRING}
                      className={`ml-auto w-fit max-w-[85%] rounded-2xl border border-[#DDD5EC] dark:border-white/[0.08] bg-[#EFEAF6] dark:bg-[#26232F] px-4 py-3 text-[16px] font-normal leading-relaxed text-[#1B1B1B] dark:text-[#ECEAE5] whitespace-pre-wrap break-words ${message.files?.length ? 'mt-2' : i > 0 ? 'mt-10' : ''}`}
                    >
                      {message.content}
                    </motion.h2>}
                    </React.Fragment>
                  ) : (
                    <motion.div
                      key={message.id}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.25, ease: 'easeOut' }}
                      className="mt-5 text-[#1B1B1B] dark:text-[#E8E6E3]"
                    >
                      <StreamingMarkdown
                        text={message.content}
                        animate={!!message.streaming}
                        onProgress={message.streaming ? stickToBottom : undefined}
                        onDone={() => message.streaming && onStreamDone(message.id)}
                        className="chat-markdown text-[15px] leading-7"
                      />
                      {!message.streaming && (
                        <ResponseActions
                          message={message}
                          onFeedback={handleFeedback}
                          onShowSources={toggleSources}
                          sourcesOpen={sourcesFor === message.id}
                          readAloud={readAloud}
                        />
                      )}
                    </motion.div>
                  )
                ))}

                <AnimatePresence>
                  {pendingRequestId && (
                    <motion.div
                      key={pendingRequestId}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0, transition: { delay: 0.18, duration: 0.25 } }}
                      exit={{ opacity: 0, transition: { duration: 0.15 } }}
                      className="mt-5"
                    >
                      <ThinkingIndicator requestId={pendingRequestId} socket={getSocket()} dark={dark} />
                    </motion.div>
                  )}
                </AnimatePresence>

                {error && !pendingRequestId && (
                  <div role="alert" className="mt-5 flex flex-wrap items-center gap-3 rounded-xl border border-[#E5484D]/30 bg-[#E5484D]/10 px-4 py-3 text-[13.5px] text-[#C62A2F] dark:text-[#FF9592]">
                    <span className="flex-1">{error}</span>
                    {messages.at(-1)?.sender === 'user' && (
                      <button
                        type="button"
                        onClick={retryLast}
                        className="rounded-lg border border-current/30 px-3 py-1 text-[13px] font-medium hover:bg-[#E5484D]/15"
                      >
                        Retry
                      </button>
                    )}
                  </div>
                )}
                <div ref={bottomRef} aria-hidden="true" />
              </motion.div>
            )}

            {/* composer: the shared-layout element that docks to the bottom */}
            <motion.div
              ref={composerRef}
              layoutId="chat-input-box"
              layout="position"
              transition={MORPH_SPRING}
              className={`relative z-10 w-full shrink-0 ${hero ? 'max-w-180 cursor-auto rounded-[22px]' : 'max-w-170 rounded-2xl'} ${
                showGlow ? 'p-0.5 overflow-hidden' : ''
              }`}
            >
              {hero && <div aria-hidden="true" className="composer-sunrim" />}
              {showGlow && (
                <div
                  aria-hidden="true"
                  className={`absolute inset-0 rounded-2xl overflow-hidden transition-opacity ease-out ${
                    glowPhase === 'fading' ? 'opacity-0 duration-600' : 'opacity-100 duration-300'
                  }`}
                >
                  <div
                    className="absolute inset-y-0"
                    style={{
                      left: 0,
                      width: '300%',
                      backgroundImage:
                        'linear-gradient(115deg, #6C5CE7, #4B8BF5, #22C1C3, #F7CB45, #FF6B9D, #6C5CE7)',
                      backgroundSize: '100% 100%',
                      animation: 'shimmerMove 2.5s linear infinite',
                      willChange: 'transform',
                    }}
                  />
                </div>
              )}
              {/* Voice glow lives on a backdrop layer: it draws under its own
                  children, so it can't wrap the (opaque) form directly. The layer
                  carries the bar's background; the form above is transparent. */}
              <VoiceBeam
                stream={mic.stream}
                active={voiceActive || !!pendingRequestId}
                processing={!!pendingRequestId}
                theme={dark ? 'dark' : 'light'}
                look="dither"
                colors={voicePalette.colors}
                bandColors={voicePalette.band}
                staticColors
                aria-hidden="true"
                className={`!absolute z-0 ${
                  hero ? 'composer-smoked inset-0 rounded-[22px]'
                    : `bg-white dark:bg-[#1C1C1D] ${showGlow ? 'inset-0.5 rounded-[14px]' : 'inset-0 rounded-2xl'}`
                }`}
              >
                <div />
              </VoiceBeam>
              <form
                onSubmit={handleSubmit}
                onPaste={(e) => { if (e.clipboardData.files.length) { e.preventDefault(); attach([...e.clipboardData.files]) } }}
                onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) e.preventDefault() }}
                onDrop={(e) => { if (e.dataTransfer.files.length) { e.preventDefault(); attach([...e.dataTransfer.files]) } }}
                className={`relative z-10 border bg-transparent transition-colors ${
                  hero
                    ? 'rounded-[22px] border-transparent p-2.5 sm:p-3'
                    : 'rounded-2xl border-[#E4DED2] dark:border-white/[0.06] px-2 py-2 shadow-[0_1px_2px_rgba(27,27,27,0.04)] dark:shadow-[0_20px_50px_-20px_rgba(0,0,0,0.6)] focus-within:border-[#CFC7DD] dark:focus-within:border-white/[0.12]'
                }`}
              >
                <Attachments files={files} onRemove={removeFile} className="px-2 pb-2 pt-1.5" />
                {(fileProblem || standIn) && (
                  <p role={fileProblem ? 'alert' : 'status'} className="px-2.5 pb-1.5 text-[13px] leading-5 text-[#3A424C] dark:text-[#D6D0C6]">
                    {fileProblem || `${currentModel.label} can’t see pictures or PDFs, so ${standIn.label} will answer this one.`}
                  </p>
                )}
                {/* home: the question gets a row of its own, in display type; thread: one compact row */}
                <div data-tips="top" className={`flex items-end gap-1.5 ${hero ? 'flex-wrap gap-y-2' : ''}`}>
                  <div ref={attachRef} className={`relative ${hero ? 'mr-auto' : ''}`}>
                    <MetalButton
                      sign="plus"
                      onClick={() => setAttachOpen((value) => !value)}
                      aria-haspopup="menu"
                      aria-expanded={attachOpen}
                      aria-label="Attach"
                      data-tip="Attach files"
                      data-keys={`${MOD} U`}
                    />

                    {attachOpen && (
                      <div role="menu" className="absolute bottom-[calc(100%+8px)] left-0 z-30 min-w-56 rounded-xl border border-[#3C3F41] bg-[#2B2B2B] p-1 shadow-[0_10px_30px_rgba(0,0,0,0.35)]">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => { setAttachOpen(false); fileInputRef.current?.click() }}
                          className="flex w-full items-center justify-between gap-5 rounded-lg px-3 py-2 text-left text-[14px] text-[#F1F1F1] hover:bg-[#414141]"
                        >
                          <span className="flex items-center gap-2">
                            <Paperclip size={16} strokeWidth={1.8} />
                            Add files
                          </span>
                          <span className="text-[12px] text-[#A8A8A8]">{MOD} U</span>
                        </button>
                      </div>
                    )}
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept={ACCEPT}
                    onChange={handleFilesSelected}
                    className="hidden"
                  />

                  <div className={`relative min-w-0 ${hero ? 'order-first basis-full' : 'flex-1'}`}>
                  {query.trim() && (
                    <motion.span
                      layoutId={`prompt-${draftId}`}
                      aria-hidden="true"
                      className="pointer-events-none absolute left-2 right-2 top-2 truncate whitespace-nowrap text-[15.5px] leading-6 text-transparent select-none"
                    >
                      {query.trim()}
                    </motion.span>
                  )}
                  <textarea
                    ref={inputRef}
                    rows={1}
                    aria-label="Your question"
                    placeholder={hero ? 'What do you want to know?' : 'Ask a follow-up'}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault()
                        handleSubmit(e)
                      }
                    }}
                    className={`block w-full hide-scrollbar border-none outline-none resize-none bg-transparent max-h-40 ${
                      hero
                        ? 'px-2.5 pt-2 pb-1 text-[17px] sm:text-[18px] leading-7 text-[#16202B] dark:text-[#FBF6EC] placeholder:text-[#55616E] dark:placeholder:text-[#C9C1B4]'
                        : 'px-2 py-2 text-[15.5px] leading-6 text-[#1B1B1B] dark:text-[#E8E6E3] placeholder:text-[#9B958C] dark:placeholder:text-[#5F6064]'
                    }`}
                  />
                  </div>


                  <ModelPicker
                    models={models}
                    value={model}
                    onChange={setModel}
                    className={pillBase + ' px-2 gap-1 !text-[12px] !text-[#6B6560] dark:!text-[#9AA0A6] disabled:opacity-60'}
                  />

                  <MetalButton
                    sign={dictation.supported ? 'mic' : 'mic-off'}
                    onClick={voiceActive ? stopVoice : startVoice}
                    aria-disabled={!dictation.supported} // not `disabled`: then it could not say why
                    aria-pressed={voiceActive}
                    aria-label={voiceActive ? 'Stop dictation' : 'Dictate'}
                    data-tip={
                      !dictation.supported ? 'This browser can’t take dictation'
                        : dictation.error === 'not-allowed' ? 'Microphone is blocked'
                        : voiceActive ? 'Stop dictation' : 'Dictate'
                    }
                  />

                  <SendOrb
                    type={pendingRequestId ? 'button' : 'submit'}
                    onClick={pendingRequestId ? cancelPending : undefined}
                    disabled={!pendingRequestId && !query.trim() && !files.length}
                    aria-label={pendingRequestId ? 'Stop generating' : 'Send'}
                    data-tip={pendingRequestId ? 'Stop generating' : 'Send'}
                    data-keys={pendingRequestId ? undefined : 'Enter'}
                    dark={dark}
                    phase={skyClock.phase}
                    gloom={incognito ? 1 : 0}
                    dateRef={hero ? homeDateRef : undefined}
                    ready={!!query.trim() || files.length > 0}
                    waiting={!!pendingRequestId}
                  />
                </div>
              </form>
            </motion.div>

            <AnimatePresence>
              {sourcesMessage?.citations?.length > 0 && (
                <SourcesPanel
                  key={sourcesMessage.id}
                  citations={sourcesMessage.citations}
                  onClose={() => setSourcesFor(null)}
                />
              )}
            </AnimatePresence>
          </main>
          </LayoutGroup>
          </MotionConfig>
          </>
          )}
        </div>

        {/* after the composer in the DOM, so Tab reaches the question before the planets */}
        {view === 'chat' && (
          <Orrery
            ref={orreryRef}
            dark={dark}
            active={hero}
            phase={skyClock.phase}
            eclipsed={incognito}
            shownDateRef={homeDateRef}
            anchorRef={composerRef}
            surfaceRef={skyRef}
            signal={query}
            onAsk={(text) => { setQuery(text); inputRef.current?.focus() }}
          />
        )}

        <FluidTips />

        {view === 'chat' && <SkyClock clock={skyClock} shown={hero && !dark} />}

        {/* signed in, it is in the account menu, under Help */}
        {guest && view === 'chat' && hero && (
          <Link
            to="/privacy"
            className={`sky-ink absolute bottom-[14px] z-20 rounded-md px-1.5 py-1 text-[13px] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-current ${dark ? 'right-4 text-[#C9C1B4]' : 'right-28 text-[#16202B]'}`}
          >
            Privacy
          </Link>
        )}

        {!guest && (
          <SettingsDialog
            section={settings}
            onSection={setSettings}
            onClose={() => setSettings(null)}
            user={user}
            onUser={(next) => dispatch(setUser(next))}
            onThemeChange={changeTheme}
            onChatsDeleted={() => { setPreviousChats([]); if (!incognito) startNewThread() }}
            onAccountDeleted={() => {
              setSettings(null)
              setPreviousChats([])
              setIncognito(false)
              startNewThread()
              dispatch(setUser(null))
            }}
          />
        )}
      </div>
    </div>
  )
}

export default Dashboard
