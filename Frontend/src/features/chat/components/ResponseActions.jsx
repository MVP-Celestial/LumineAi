import React, { useEffect, useRef, useState } from 'react'
import { Check, Copy, ThumbsDown, ThumbsUp, Volume2, VolumeX } from 'lucide-react'

import { hostOf } from '../utils/url'

// Small letter badge per site (no third-party favicon requests).
export function SiteBadge({ url, className = '' }) {
  const host = hostOf(url)
  let hue = 0
  for (const ch of host) hue = (hue * 31 + ch.charCodeAt(0)) % 360
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-full text-[9px] font-bold uppercase text-white ring-2 ring-[#FAF8F4] dark:ring-[#131314] ${className}`}
      style={{ background: `hsl(${hue} 35% 42%)` }}
    >
      {host.charAt(0) || '?'}
    </span>
  )
}

const btn =
  'inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#9B958C] dark:text-[#80868B] hover:bg-[#F1EDE6] dark:hover:bg-[#2A2A2C] hover:text-[#1B1B1B] dark:hover:text-[#E8E6E3] transition-colors'

/**
 * Action row under an assistant answer: copy, like, dislike, read aloud, sources.
 */
export default function ResponseActions({
  message,
  onFeedback,
  onShowSources,
  sourcesOpen,
  readAloud,
}) {
  const [copied, setCopied] = useState(false)
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message.content)
    } catch {
      // clipboard API blocked (non-secure context): fall back to a hidden textarea
      const ta = Object.assign(document.createElement('textarea'), { value: message.content })
      ta.style.position = 'fixed'; ta.style.opacity = '0'
      document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove()
    }
    setCopied(true)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setCopied(false), 1500)
  }

  const citations = message.citations || []
  const speaking = readAloud?.speakingId === message.id

  return (
    <div data-tips="top" className="mt-3 flex items-center gap-0.5 -ml-1.5">
      <button type="button" onClick={copy} className={btn} aria-label={copied ? 'Copied' : 'Copy'} data-tip={copied ? 'Copied' : 'Copy'}>
        {copied ? <Check size={15} strokeWidth={2} className="text-[#30A46C]" /> : <Copy size={15} strokeWidth={1.8} />}
      </button>

      {!message.unsaved && <>
      <button
        type="button"
        onClick={() => onFeedback(message.id, message.feedback === 'up' ? null : 'up')}
        aria-pressed={message.feedback === 'up'}
        aria-label="Good response"
        data-tip="Good response"
        className={`${btn} ${message.feedback === 'up' ? '!text-[#423368] dark:!text-[#B7A9E0]' : ''}`}
      >
        <ThumbsUp size={15} strokeWidth={1.8} fill={message.feedback === 'up' ? 'currentColor' : 'none'} />
      </button>

      <button
        type="button"
        onClick={() => onFeedback(message.id, message.feedback === 'down' ? null : 'down')}
        aria-pressed={message.feedback === 'down'}
        aria-label="Bad response"
        data-tip="Bad response"
        className={`${btn} ${message.feedback === 'down' ? '!text-[#423368] dark:!text-[#B7A9E0]' : ''}`}
      >
        <ThumbsDown size={15} strokeWidth={1.8} fill={message.feedback === 'down' ? 'currentColor' : 'none'} />
      </button>
      </>}

      {readAloud?.supported && (
        <button
          type="button"
          onClick={() => readAloud.speak(message.id, message.content)}
          aria-label={speaking ? 'Stop reading' : 'Read aloud'}
          data-tip={speaking ? 'Stop reading' : 'Read aloud'}
          className={`${btn} ${speaking ? '!text-[#423368] dark:!text-[#B7A9E0]' : ''}`}
        >
          {speaking ? <VolumeX size={15} strokeWidth={1.8} /> : <Volume2 size={15} strokeWidth={1.8} />}
        </button>
      )}

      {citations.length > 0 && (
        <button
          type="button"
          onClick={() => onShowSources(message.id)}
          aria-expanded={sourcesOpen}
          className={`ml-2 inline-flex h-8 items-center gap-2 rounded-full pl-1.5 pr-3 text-[13px] transition-colors hover:bg-[#F1EDE6] dark:hover:bg-[#2A2A2C] ${sourcesOpen ? 'bg-[#F1EDE6] dark:bg-[#2A2A2C] text-[#1B1B1B] dark:text-[#E8E6E3]' : 'text-[#6B6560] dark:text-[#9AA0A6]'}`}
        >
          <span className="flex -space-x-1.5">
            {citations.slice(0, 3).map((c) => <SiteBadge key={c.url} url={c.url} className="h-4.5 w-4.5" />)}
          </span>
          {citations.length} {citations.length === 1 ? 'source' : 'sources'}
        </button>
      )}
    </div>
  )
}
