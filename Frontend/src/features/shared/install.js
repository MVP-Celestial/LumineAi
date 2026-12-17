import { useSyncExternalStore } from 'react'

// Installing Lumine as an app. Chrome and Edge fire `beforeinstallprompt` once,
// soon after load, so it is caught here (imported by main.jsx) and kept for later.
// Safari and Firefox never fire it: there we can only explain the steps.

const standalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true

let prompt = null
let status = standalone() ? 'installed' : 'manual' // 'ready' | 'installed' | 'manual'
const listeners = new Set()
const set = (next) => { status = next; listeners.forEach((fn) => fn()) }
const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn) }

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  prompt = e
  set('ready')
})
window.addEventListener('appinstalled', () => { prompt = null; set('installed') })

export const useInstallStatus = () => useSyncExternalStore(subscribe, () => status)

/** Opens the browser's install prompt. The event can be used only once. */
export async function install() {
  if (!prompt) return
  const e = prompt
  prompt = null
  set('manual') // used up: until the answer comes, offer the manual steps
  await e.prompt()
  const { outcome } = await e.userChoice
  if (outcome === 'accepted') set('installed')
}
