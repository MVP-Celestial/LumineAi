import { useSyncExternalStore } from 'react'

// Settings kept in this browser: theme, answer language and the light-mode sky's time.
// Any component can read them with usePreferences(); changes reach all of them.

// `id` is what the server knows (Backend/src/services/ai.service.js);
// `speech` is for dictation and read-aloud.
export const LANGUAGES = [
  { id: 'auto', label: 'Same as my question' },
  { id: 'en', label: 'English', speech: 'en-US' },
  { id: 'hi', label: 'हिन्दी', speech: 'hi-IN' },
  { id: 'es', label: 'Español', speech: 'es-ES' },
  { id: 'fr', label: 'Français', speech: 'fr-FR' },
  { id: 'de', label: 'Deutsch', speech: 'de-DE' },
  { id: 'ja', label: '日本語', speech: 'ja-JP' },
]
const THEMES = ['system', 'light', 'dark']

const read = () => {
  const theme = localStorage.getItem('themeMode')
  // the menu used to save the label itself ("English"), so accept that too
  const lang = localStorage.getItem('language')
  const known = LANGUAGES.find((l) => l.id === lang || l.label === lang)
  // 'live' follows the clock; a number is a place between sunrise (0) and sunset (1)
  const sky = Number.parseFloat(localStorage.getItem('skyTime'))
  return {
    theme: THEMES.includes(theme) ? theme : 'system',
    language: known?.id || 'auto',
    skyTime: sky >= 0 && sky <= 1 ? sky : 'live',
  }
}

let state = read()
const listeners = new Set()
const emit = () => listeners.forEach((fn) => fn())
const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn) }

export function setPreference(key, value) {
  state = { ...state, [key]: value }
  localStorage.setItem(key === 'theme' ? 'themeMode' : key, value)
  emit()
}
// changed in another tab
window.addEventListener('storage', () => { state = read(); emit() })

export const usePreferences = () => useSyncExternalStore(subscribe, () => state)

const darkQuery = window.matchMedia('(prefers-color-scheme: dark)')
const subscribeSystem = (fn) => {
  darkQuery.addEventListener('change', fn)
  return () => darkQuery.removeEventListener('change', fn)
}

/** Would this theme choice be dark right now? */
export const resolveDark = (theme) => (theme === 'system' ? darkQuery.matches : theme === 'dark')

/** true while the app should be dark; follows the OS when the theme is "system" */
export function useDark() {
  const { theme } = usePreferences()
  const system = useSyncExternalStore(subscribeSystem, () => darkQuery.matches)
  return theme === 'system' ? system : theme === 'dark'
}

export const speechLang = (language) =>
  LANGUAGES.find((l) => l.id === language)?.speech || navigator.language || 'en-US'
