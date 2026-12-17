import React, { useEffect, useMemo, useState } from 'react'
import { Library } from 'lucide-react'
import { getLibrary } from '../service/explore.api'
import { PageShell, Tabs, EmptyState, ImageTile, Lightbox } from '../components/ExploreUI'
import { timeAgo } from '../constants'

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'generated', label: 'Generated' },
  { id: 'chats', label: 'From chats' },
]
const SOURCE_LABEL = { generated: 'Generated', sent: 'You sent', response: 'In an answer' }

export default function LibraryView() {
  const [items, setItems] = useState([])
  const [status, setStatus] = useState('loading')
  const [filter, setFilter] = useState('all')
  const [open, setOpen] = useState(null)

  useEffect(() => {
    getLibrary()
      .then((d) => { setItems(d.items || []); setStatus('ok') })
      .catch(() => setStatus('error'))
  }, [])

  const shown = useMemo(() => items.filter((i) =>
    filter === 'all' ? true : filter === 'generated' ? i.source === 'generated' : i.source !== 'generated'
  ), [items, filter])

  return (
    <PageShell title="Library" subtitle="Every image from your generations and your conversations.">
      <Tabs tabs={FILTERS} value={filter} onChange={setFilter} />

      {status === 'loading' && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4" aria-hidden="true">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="aspect-square rounded-xl bg-[#E4DED2] dark:bg-[#26272A] motion-safe:animate-pulse" />
          ))}
        </div>
      )}
      {status === 'error' && <EmptyState icon={Library} title="Couldn’t load your library">Check that the backend is running.</EmptyState>}
      {status === 'ok' && !shown.length && (
        <EmptyState icon={Library} title="Nothing here yet">
          Images you generate on the Images page, and images in your chats, will collect here.
        </EmptyState>
      )}

      {status === 'ok' && shown.length > 0 && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {shown.map((item) => (
            <figure key={item.id}>
              <ImageTile src={item.url} alt={item.caption} ratio="1 / 1" onClick={() => setOpen(item)} />
              <figcaption className="mt-2 px-0.5">
                <p className="line-clamp-1 text-[13px]">{item.caption || 'Untitled'}</p>
                <p className="text-[11.5px] text-[#9B958C] dark:text-[#80868B]">
                  {SOURCE_LABEL[item.source]} · {timeAgo(item.createdAt)}
                </p>
              </figcaption>
            </figure>
          ))}
        </div>
      )}

      <Lightbox item={open} onClose={() => setOpen(null)} />
    </PageShell>
  )
}
