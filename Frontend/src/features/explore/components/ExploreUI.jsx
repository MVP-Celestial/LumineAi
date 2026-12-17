import React, { useEffect, useState } from 'react'
import { X } from 'lucide-react'

// Page shell shared by Library / Images / Discover.
export function PageShell({ title, subtitle, actions, children }) {
  return (
    <main className="hide-scrollbar min-h-0 flex-1 overflow-y-auto px-5 sm:px-8">
      <div className="mx-auto w-full max-w-5xl pt-10 pb-16">
        <div className="mb-7 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-['Fraunces'] text-[28px] sm:text-[32px] font-medium leading-tight">{title}</h1>
            {subtitle && <p className="mt-1.5 text-[14px] text-[#6B6560] dark:text-[#9AA0A6]">{subtitle}</p>}
          </div>
          {actions}
        </div>
        {children}
      </div>
    </main>
  )
}

export function Tabs({ tabs, value, onChange }) {
  return (
    <div role="tablist" className="hide-scrollbar mb-6 flex gap-1.5 overflow-x-auto">
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={value === t.id}
          onClick={() => onChange(t.id)}
          className={`shrink-0 rounded-full px-3.5 py-1.5 text-[13.5px] transition-colors ${
            value === t.id
              ? 'bg-[#1B1B1B] text-white dark:bg-[#E8E6E3] dark:text-[#131314]'
              : 'text-[#6B6560] dark:text-[#9AA0A6] hover:bg-[#F1EDE6] dark:hover:bg-[#232325]'
          }`}
        >
          {t.label}
        </button>
      ))}
    </div>
  )
}

export function EmptyState({ icon: Icon, title, children }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-[#E4DED2] dark:border-[#2E3033] px-6 py-16 text-center">
      {Icon && <Icon size={28} strokeWidth={1.5} className="mb-3 text-[#9B958C] dark:text-[#6B6560]" />}
      <p className="text-[15px] font-medium">{title}</p>
      {children && <div className="mt-1.5 max-w-sm text-[13.5px] text-[#6B6560] dark:text-[#9AA0A6]">{children}</div>}
    </div>
  )
}

// Image tile that shimmers until the image has actually loaded.
export function ImageTile({ src, alt, ratio, className = '', onClick, children }) {
  const [state, setState] = useState('loading') // loading | ok | error
  useEffect(() => setState('loading'), [src])
  return (
    <div
      className={`group relative overflow-hidden rounded-xl bg-[#EFEBE4] dark:bg-[#1E1F20] ${className}`}
      style={ratio ? { aspectRatio: ratio } : undefined}
    >
      {state === 'loading' && <div className="absolute inset-0 motion-safe:animate-pulse bg-[#E4DED2] dark:bg-[#26272A]" />}
      {state === 'error' ? (
        <div className="flex h-full min-h-40 items-center justify-center p-4 text-center text-[12.5px] text-[#9B958C]">
          Image couldn’t load
        </div>
      ) : (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          onLoad={() => setState('ok')}
          onError={() => setState('error')}
          onClick={onClick}
          className={`block h-full w-full object-cover transition-opacity duration-500 ${state === 'ok' ? 'opacity-100' : 'opacity-0'} ${onClick ? 'cursor-zoom-in' : ''}`}
        />
      )}
      {children}
    </div>
  )
}

export function Lightbox({ item, onClose }) {
  useEffect(() => {
    if (!item) return
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [item, onClose])
  if (!item) return null
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm" onClick={onClose} role="dialog" aria-modal="true">
      <button type="button" onClick={onClose} aria-label="Close" className="absolute right-4 top-4 rounded-full p-2 text-white/80 hover:bg-white/10 hover:text-white">
        <X size={20} />
      </button>
      <figure className="max-h-full max-w-4xl" onClick={(e) => e.stopPropagation()}>
        <img src={item.url} alt={item.caption} className="max-h-[80vh] rounded-xl object-contain" />
        {item.caption && <figcaption className="mt-3 text-center text-[14px] text-white/80">{item.caption}</figcaption>}
      </figure>
    </div>
  )
}
