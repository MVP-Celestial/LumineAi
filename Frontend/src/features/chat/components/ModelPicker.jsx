import React, { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'

/**
 * Pill dropdown listing the models the backend actually supports
 * (from GET /api/chat/models). Opens upward, since it sits in the composer.
 */
export default function ModelPicker({ models, value, onChange, className = '' }) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef(null)
  const current = models.find((m) => m.id === value)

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

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        data-tip="Choose model"
        disabled={!models.length}
        className={className}
      >
        <span className="max-w-20 truncate sm:max-w-36">{current?.label || (models.length ? 'Choose model' : 'Loading…')}</span>
        <ChevronDown size={12} strokeWidth={2} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <ul
          role="listbox"
          aria-label="Model"
          className="absolute bottom-[calc(100%+8px)] right-0 z-30 w-64 rounded-xl border border-[#E4DED2] dark:border-[#3C3F41] bg-white dark:bg-[#232325] p-1 shadow-[0_12px_32px_rgba(0,0,0,0.3)]"
        >
          {models.map((m) => (
            <li key={m.id}>
              <button
                type="button"
                role="option"
                aria-selected={m.id === value}
                onClick={() => { onChange(m.id); setOpen(false) }}
                className="flex w-full items-start gap-3 rounded-lg px-3 py-2 text-left hover:bg-[#F1EDE6] dark:hover:bg-[#2F2F31]"
              >
                <span className="flex-1 min-w-0">
                  <span className="block text-[14px] text-[#1B1B1B] dark:text-[#E8E6E3]">{m.label}</span>
                  {m.description && (
                    <span className="block text-[12px] text-[#6B6560] dark:text-[#9AA0A6]">{m.description}</span>
                  )}
                </span>
                {m.id === value && <Check size={16} className="mt-0.5 text-[#423368] dark:text-[#B7A9E0]" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
