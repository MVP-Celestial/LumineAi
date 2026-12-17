import React, { useState } from 'react'
import { FileText, ImageIcon, X } from 'lucide-react'
import { API_URL } from '../../../app/config'

const sizeOf = (bytes) => (bytes < 1e6 ? `${Math.max(1, Math.round(bytes / 1000))} KB` : `${(bytes / 1e6).toFixed(1)} MB`)

// From this tab right after it was picked, from the server in a saved chat.
function Picture({ file, className }) {
  const [gone, setGone] = useState(false)
  if (gone) {
    return (
      <span className={`${className} flex items-center justify-center bg-black/[0.06] dark:bg-white/[0.08]`}>
        <ImageIcon size={18} strokeWidth={1.6} />
      </span>
    )
  }
  return (
    <img
      src={file.preview || `${API_URL}/chat/attachments/${file.id}`}
      alt={file.name}
      crossOrigin={file.preview ? undefined : 'use-credentials'}
      onError={() => setGone(true)}
      className={`${className} object-cover`}
    />
  )
}

/** Attached files, in the question box (with `onRemove`) or above a sent question. */
export default function Attachments({ files, onRemove, className = '' }) {
  if (!files?.length) return null
  return (
    <ul className={`flex flex-wrap items-end gap-2 ${className}`} aria-label="Attached files">
      {files.map((file) => {
        const picture = file.kind === 'image'
        return (
          <li
            key={file.id}
            className={`relative flex min-h-14 items-center rounded-xl text-left text-[#1B1B1B] dark:text-[#ECEAE5] ${
              picture ? '' : 'max-w-60 gap-2.5 border border-black/10 bg-white/70 py-2 pl-3 pr-5 dark:border-white/[0.12] dark:bg-white/[0.07]'
            }`}
          >
            {picture ? (
              <Picture file={file} className={onRemove ? 'h-14 w-14 rounded-xl' : 'h-40 w-40 rounded-xl sm:h-52 sm:w-52'} />
            ) : (
              <>
                <FileText size={18} strokeWidth={1.6} className="shrink-0" />
                <span className="min-w-0">
                  <span className="block truncate text-[13px] font-medium leading-4">{file.name}</span>
                  <span className="block text-[12px] leading-4 text-[#5A554F] dark:text-[#B5B1AA]">{sizeOf(file.size)}</span>
                </span>
              </>
            )}
            {onRemove && (
              <button
                type="button"
                onClick={() => onRemove(file.id)}
                aria-label={`Remove ${file.name}`}
                className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#1B1B1B] text-white ring-2 ring-white after:absolute after:-inset-2 hover:bg-[#444] dark:bg-[#ECEAE5] dark:text-[#131314] dark:ring-[#1C1C1D]"
              >
                <X size={12} strokeWidth={2.4} />
              </button>
            )}
          </li>
        )
      })}
    </ul>
  )
}
