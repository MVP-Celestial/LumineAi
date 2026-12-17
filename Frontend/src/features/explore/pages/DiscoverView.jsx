import React, { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Newspaper, RotateCw } from 'lucide-react'
import { getNews } from '../service/explore.api'
import { PageShell, Tabs, EmptyState } from '../components/ExploreUI'
import { NEWS_TABS, timeAgo } from '../constants'
import { hostOf } from '../../chat/utils/url'


export default function DiscoverView() {
  const [params, setParams] = useSearchParams()
  const category = NEWS_TABS.some((t) => t.id === params.get('c')) ? params.get('c') : 'top'
  const [items, setItems] = useState([])
  const [status, setStatus] = useState('loading') // loading | ok | error

  const load = useCallback(() => {
    let cancelled = false
    setStatus('loading')
    getNews(category)
      .then((d) => { if (!cancelled) { setItems(d.items || []); setStatus('ok') } })
      .catch(() => { if (!cancelled) setStatus('error') })
    return () => { cancelled = true }
  }, [category])

  useEffect(() => load(), [load])

  const [lead, ...rest] = items

  return (
    <PageShell
      title="Discover"
      subtitle="Fresh headlines from the last few days, pulled live from the web."
      actions={
        <button
          type="button"
          onClick={load}
          disabled={status === 'loading'}
          className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] text-[#6B6560] dark:text-[#9AA0A6] hover:bg-[#F1EDE6] dark:hover:bg-[#232325] disabled:opacity-50"
        >
          <RotateCw size={14} className={status === 'loading' ? 'animate-spin' : ''} /> Refresh
        </button>
      }
    >
      <Tabs tabs={NEWS_TABS} value={category} onChange={(c) => setParams({ c })} />

      {status === 'loading' && (
        <div className="grid gap-4 sm:grid-cols-2" aria-hidden="true">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="space-y-2.5 rounded-2xl border border-[#E4DED2] dark:border-[#2E3033] p-5">
              <div className="h-3 w-24 rounded-full bg-[#E4DED2] dark:bg-[#26272A] motion-safe:animate-pulse" />
              <div className="h-4 w-[90%] rounded-full bg-[#E4DED2] dark:bg-[#26272A] motion-safe:animate-pulse" />
              <div className="h-3 w-[70%] rounded-full bg-[#E4DED2] dark:bg-[#26272A] motion-safe:animate-pulse" />
            </div>
          ))}
        </div>
      )}

      {status === 'error' && (
        <EmptyState icon={Newspaper} title="Couldn’t load the news">
          Check that the backend is running and TAVILY_API_KEY is set, then hit Refresh.
        </EmptyState>
      )}

      {status === 'ok' && !items.length && <EmptyState icon={Newspaper} title="No stories right now" />}

      {status === 'ok' && lead && (
        <div className="space-y-4">
          <a
            href={lead.url}
            target="_blank"
            rel="noopener noreferrer"
            className="block rounded-2xl border border-[#E4DED2] dark:border-[#2E3033] bg-white dark:bg-[#1A1A1B] p-6 transition-colors hover:border-[#8E7BBE]/60"
          >
            <Meta item={lead} />
            <h2 className="mt-2 font-['Fraunces'] text-[22px] sm:text-[26px] font-medium leading-snug">{lead.title}</h2>
            {lead.snippet && <p className="mt-2 line-clamp-3 text-[14.5px] leading-relaxed text-[#6B6560] dark:text-[#9AA0A6]">{lead.snippet}</p>}
          </a>

          <div className="grid gap-4 sm:grid-cols-2">
            {rest.map((n) => (
              <a
                key={n.url}
                href={n.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex flex-col rounded-2xl border border-[#E4DED2] dark:border-[#2E3033] p-5 transition-colors hover:border-[#8E7BBE]/60 hover:bg-white dark:hover:bg-[#1A1A1B]"
              >
                <Meta item={n} />
                <h3 className="mt-1.5 line-clamp-2 text-[15.5px] font-medium leading-snug">{n.title}</h3>
                {n.snippet && <p className="mt-1.5 line-clamp-2 text-[13.5px] leading-snug text-[#6B6560] dark:text-[#9AA0A6]">{n.snippet}</p>}
              </a>
            ))}
          </div>
        </div>
      )}
    </PageShell>
  )
}

function Meta({ item }) {
  return (
    <p className="flex items-center gap-1.5 text-[12px] text-[#9B958C] dark:text-[#80868B]">
      <span className="truncate">{hostOf(item.url)}</span>
      {item.publishedDate && <><span>·</span><span className="shrink-0">{timeAgo(item.publishedDate)}</span></>}
    </p>
  )
}
