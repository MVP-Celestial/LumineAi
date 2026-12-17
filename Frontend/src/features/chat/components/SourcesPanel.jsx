import React, { useEffect } from 'react'
import { motion } from 'framer-motion'
import { ExternalLink, X } from 'lucide-react'
import { SiteBadge } from './ResponseActions'
import { hostOf } from '../utils/url'

/**
 * Right-hand panel listing the pages an answer was built from.
 * Esc or the X closes it.
 */
export default function SourcesPanel({ citations, onClose }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <motion.aside
      initial={{ opacity: 0, x: 24 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 24 }}
      transition={{ type: 'spring', stiffness: 380, damping: 34, mass: 0.8 }}
      aria-label="Sources"
      className="absolute right-3 top-3 z-30 flex max-h-[calc(100%-1.5rem)] w-[min(340px,calc(100%-1.5rem))] flex-col rounded-2xl border border-[#E4DED2] dark:border-[#2E3033] bg-white/95 dark:bg-[#1A1A1B]/95 backdrop-blur shadow-[0_16px_40px_rgba(0,0,0,0.25)]"
    >
      <div className="flex items-center justify-between px-4 pt-3.5 pb-2">
        <h3 className="text-[14px] font-medium text-[#6B6560] dark:text-[#9AA0A6]">
          Sources <span className="text-[#9B958C] dark:text-[#6B6560]">· {citations.length}</span>
        </h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close sources"
          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#9B958C] hover:bg-[#F1EDE6] dark:hover:bg-[#2A2A2C] hover:text-[#1B1B1B] dark:hover:text-[#E8E6E3]"
        >
          <X size={16} />
        </button>
      </div>

      <ol className="hide-scrollbar flex-1 space-y-1 overflow-y-auto px-2 pb-2">
        {citations.map((c, i) => (
          <li key={c.url}>
            <a
              href={c.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex gap-3 rounded-xl px-2 py-2.5 hover:bg-[#F1EDE6] dark:hover:bg-[#232325]"
            >
              <SiteBadge url={c.url} className="mt-0.5 h-5 w-5 !ring-0" />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5 text-[12px] text-[#9B958C] dark:text-[#80868B]">
                  <span className="truncate">{hostOf(c.url)}</span>
                  <span className="text-[11px]">· {i + 1}</span>
                  <ExternalLink size={11} className="ml-auto shrink-0 opacity-0 group-hover:opacity-70" />
                </span>
                <span className="mt-0.5 line-clamp-2 block text-[14px] leading-snug text-[#1B1B1B] dark:text-[#E8E6E3]">
                  {c.title}
                </span>
                {c.snippet && (
                  <span className="mt-1 line-clamp-3 block text-[13px] leading-snug text-[#6B6560] dark:text-[#9AA0A6]">
                    {c.snippet}
                  </span>
                )}
              </span>
            </a>
          </li>
        ))}
      </ol>
    </motion.aside>
  )
}
