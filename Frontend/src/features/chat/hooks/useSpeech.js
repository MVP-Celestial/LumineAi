import { useCallback, useEffect, useRef, useState } from 'react'

const Recognition =
  typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition)

/**
 * Speech → text (dictation) with the browser's Web Speech API.
 * onText(fullText) is called live with interim + final results.
 * Supported in Chrome / Edge / Safari; not in Firefox (supported === false).
 */
export function useDictation({ onText, lang } = {}) {
  const [listening, setListening] = useState(false)
  const [error, setError] = useState(null)
  const recRef = useRef(null)
  const onTextRef = useRef(onText)
  onTextRef.current = onText

  const stop = useCallback(() => {
    recRef.current?.stop()
  }, [])

  const start = useCallback((baseText = '') => {
    if (!Recognition || recRef.current) return
    const rec = new Recognition()
    rec.lang = lang || navigator.language || 'en-US'
    rec.continuous = true
    rec.interimResults = true

    let finalText = ''
    const prefix = baseText.trim() ? baseText.trimEnd() + ' ' : ''

    rec.onresult = (event) => {
      let interim = ''
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const r = event.results[i]
        if (r.isFinal) finalText += r[0].transcript
        else interim += r[0].transcript
      }
      onTextRef.current?.(prefix + (finalText + interim).replace(/\s+/g, ' ').trimStart())
    }
    rec.onerror = (e) => {
      if (e.error !== 'aborted' && e.error !== 'no-speech') setError(e.error)
    }
    rec.onend = () => {
      recRef.current = null
      setListening(false)
    }

    setError(null)
    recRef.current = rec
    rec.start()
    setListening(true)
  }, [lang])

  useEffect(() => () => recRef.current?.abort(), [])

  return { supported: !!Recognition, listening, error, start, stop }
}

// Turn markdown into plain text worth reading aloud.
function toSpeakable(markdown) {
  return markdown
    .replace(/```[\s\S]*?```/g, ' (code block) ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/[*_~>|]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Text → speech with speechSynthesis. One utterance at a time;
 * speak(id, text) toggles if the same id is already speaking.
 */
export function useReadAloud({ lang } = {}) {
  const supported = typeof window !== 'undefined' && 'speechSynthesis' in window
  const [speakingId, setSpeakingId] = useState(null)

  const stop = useCallback(() => {
    if (!supported) return
    window.speechSynthesis.cancel()
    setSpeakingId(null)
  }, [supported])

  const speak = useCallback((id, markdown) => {
    if (!supported) return
    window.speechSynthesis.cancel()
    if (speakingId === id) { setSpeakingId(null); return }

    const u = new SpeechSynthesisUtterance(toSpeakable(markdown))
    u.lang = lang || navigator.language || 'en-US'
    u.onend = u.onerror = () => setSpeakingId((cur) => (cur === id ? null : cur))
    setSpeakingId(id)
    window.speechSynthesis.speak(u)
  }, [supported, speakingId, lang])

  useEffect(() => () => { if (supported) window.speechSynthesis.cancel() }, [supported])

  return { supported, speakingId, speak, stop }
}
