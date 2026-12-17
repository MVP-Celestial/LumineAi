import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDownRight, ArrowUp, ArrowUpRight, ChevronDown, Loader2, Plus, Search, Star } from 'lucide-react'
import Sparkline from '../components/Sparkline'
import { getOverview, getQuotes, getSummary, searchSymbols } from '../service/finance.api'
import { hostOf } from '../../chat/utils/url'

const REGIONS = [
  { id: 'IN', label: 'India Markets', flag: '🇮🇳', ask: 'Ask anything about Indian markets' },
  { id: 'US', label: 'US Markets', flag: '🇺🇸', ask: 'Ask anything about US markets' },
  { id: 'CRYPTO', label: 'Crypto', flag: '₿', ask: 'Ask anything about crypto' },
]
const REFRESH_MS = 60_000

// ---- formatting ---------------------------------------------------------------
const num = (v, digits = 2) =>
  v == null ? '–' : v.toLocaleString('en-IN', { minimumFractionDigits: digits, maximumFractionDigits: digits })
const price = (q) => {
  if (q.price == null) return '–'
  if (q.type === 'INDEX') return num(q.price)
  try {
    return new Intl.NumberFormat(q.currency === 'INR' ? 'en-IN' : 'en-US', {
      style: 'currency', currency: q.currency || 'USD', maximumFractionDigits: q.price < 10 ? 4 : 2,
    }).format(q.price)
  } catch { return num(q.price) }
}
const signed = (v, digits = 2, suffix = '') => (v == null ? '–' : `${v >= 0 ? '+' : ''}${num(v, digits)}${suffix}`)
const tone = (v) => (v == null ? 'text-[#9B958C]' : v >= 0 ? 'text-[#16A34A] dark:text-[#22C55E]' : 'text-[#DC2626] dark:text-[#EF4444]')
const ago = (ts) => {
  if (!ts) return ''
  const s = Math.round((Date.now() - ts) / 1000)
  return s < 60 ? `${s} seconds ago` : s < 3600 ? `${Math.round(s / 60)} min ago` : `${Math.round(s / 3600)} h ago`
}

// ---- watchlist (per region, saved in this browser) ----------------------------
const wlKey = (region) => `watchlist:${region}`
const loadWatchlist = (region) => {
  try { return JSON.parse(localStorage.getItem(wlKey(region))) } catch { return null }
}

export default function FinanceView({ onAsk }) {
  const [region, setRegion] = useState(() => localStorage.getItem('finance:region') || 'IN')
  const [overview, setOverview] = useState(null)
  const [ovError, setOvError] = useState(false)
  const [summary, setSummary] = useState(null)
  const [sumState, setSumState] = useState('loading')
  const [openItem, setOpenItem] = useState(0)
  const [watchSymbols, setWatchSymbols] = useState(null)
  const [watchQuotes, setWatchQuotes] = useState([])
  const [question, setQuestion] = useState('')
  const [, tick] = useState(0) // re-render "updated x ago"

  const regionInfo = REGIONS.find((r) => r.id === region) || REGIONS[0]
  useEffect(() => { localStorage.setItem('finance:region', region) }, [region])

  // overview (top assets) + auto refresh while the tab is visible
  const loadOverview = useCallback(() => {
    getOverview(region)
      .then((d) => { setOverview(d); setOvError(false) })
      .catch(() => setOvError(true))
  }, [region])

  useEffect(() => {
    setOverview(null)
    loadOverview()
    const t = setInterval(() => { if (!document.hidden) loadOverview() }, REFRESH_MS)
    return () => clearInterval(t)
  }, [loadOverview])

  // AI market summary (server caches it for 15 min)
  useEffect(() => {
    let off = false
    setSumState('loading')
    setOpenItem(0)
    getSummary(region)
      .then((d) => { if (!off) { setSummary(d); setSumState('ok') } })
      .catch(() => { if (!off) setSumState('error') })
    return () => { off = true }
  }, [region])

  // watchlist: saved list, or the region's default the first time
  useEffect(() => { setWatchSymbols(loadWatchlist(region)) }, [region])
  useEffect(() => {
    if (watchSymbols === null && overview?.region === region) setWatchSymbols(overview.defaultWatchlist)
  }, [watchSymbols, overview, region])
  useEffect(() => {
    if (watchSymbols) localStorage.setItem(wlKey(region), JSON.stringify(watchSymbols))
  }, [watchSymbols, region])

  const loadWatch = useCallback(() => {
    if (!watchSymbols) return
    getQuotes(watchSymbols).then((d) => setWatchQuotes(d.quotes || [])).catch(() => {})
  }, [watchSymbols])
  useEffect(() => {
    loadWatch()
    const t = setInterval(() => { if (!document.hidden) loadWatch() }, REFRESH_MS)
    return () => clearInterval(t)
  }, [loadWatch])

  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 15_000); return () => clearInterval(t) }, [])

  const addSymbol = (sym) => setWatchSymbols((cur) => (cur?.includes(sym) ? cur : [...(cur || []), sym]))
  const removeSymbol = (sym) => setWatchSymbols((cur) => (cur || []).filter((s) => s !== sym))

  const ask = (text) => {
    const t = text.trim()
    if (t) onAsk(t, `finance:${region}`)
  }

  const status = overview && overview.region === region ? overview : null
  const when = status
    ? new Date(status.asOf).toLocaleString('en-IN', { timeZone: status.timezone, day: 'numeric', month: 'short', year: 'numeric', timeZoneName: 'short' })
    : ''

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      {/* top bar */}
      <header className="flex shrink-0 items-center gap-4 border-b border-[#E4DED2] dark:border-[#232326] px-5 sm:px-8 py-2.5">
        <h1 className="shrink-0 text-[15px] text-[#6B6560] dark:text-[#9AA0A6]">Finance</h1>
        <SymbolSearch onPick={(r) => addSymbol(r.symbol)} />
      </header>

      <main className="hide-scrollbar min-h-0 flex-1 overflow-y-auto px-5 sm:px-8">
        <div className="mx-auto grid w-full max-w-6xl gap-8 pt-5 pb-40 lg:grid-cols-[minmax(0,1fr)_340px]">
          {/* tabs + status */}
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#E4DED2] dark:border-[#232326] lg:col-span-2">
            <div role="tablist" className="hide-scrollbar flex gap-6 overflow-x-auto">
              {REGIONS.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  role="tab"
                  aria-selected={region === r.id}
                  onClick={() => setRegion(r.id)}
                  className={`-mb-px flex shrink-0 items-center gap-2 border-b-2 pb-3 text-[15px] transition-colors ${
                    region === r.id ? 'border-[#1B1B1B] dark:border-[#E8E6E3] text-[#1B1B1B] dark:text-[#E8E6E3]' : 'border-transparent text-[#6B6560] dark:text-[#9AA0A6] hover:text-[#1B1B1B] dark:hover:text-[#E8E6E3]'
                  }`}
                >
                  <span aria-hidden="true">{r.flag}</span> {r.label}
                </button>
              ))}
            </div>
            {status && (
              <div className="pb-3 text-right text-[12.5px] leading-5">
                {status.sentiment && (
                  <p className={status.sentiment === 'Bullish' ? 'text-[#16A34A] dark:text-[#22C55E]' : status.sentiment === 'Bearish' ? 'text-[#DC2626] dark:text-[#EF4444]' : 'text-[#B7791F]'}>
                    <span className="mr-1.5 tracking-[-0.2em]" aria-hidden="true">||||||||</span>{status.sentiment} sentiment
                  </p>
                )}
                <p className="text-[#6B6560] dark:text-[#9AA0A6]">
                  {region === 'CRYPTO' ? 'Trading 24/7' : status.marketOpen ? 'Markets open' : 'Markets closed'} · {when}
                </p>
              </div>
            )}
          </div>

          {/* left column */}
          <div className="min-w-0 space-y-9">
            <section>
              <h2 className="mb-3 text-[15px] font-medium">Top Assets</h2>
              {ovError && !status && <p className="text-[13.5px] text-[#DC2626]">Market data is unavailable right now. Retrying every minute.</p>}
              <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                {(status?.assets || Array.from({ length: 4 }, () => null)).map((a, i) => (
                  <AssetCard key={a?.symbol || i} asset={a} onAsk={ask} />
                ))}
              </div>
            </section>

            <section>
              <div className="mb-3 flex items-baseline justify-between">
                <h2 className="text-[15px] font-medium">Market Summary</h2>
                {sumState === 'ok' && <span className="text-[12.5px] text-[#9B958C]">Updated {ago(summary.updatedAt)}</span>}
              </div>
              <div className="overflow-hidden rounded-2xl border border-[#E4DED2] dark:border-[#26262A]">
                {sumState === 'loading' && (
                  <div className="space-y-3 p-5" aria-label="Loading summary">
                    {['w-2/3', 'w-full', 'w-1/2', 'w-3/5', 'w-1/2'].map((w, i) => (
                      <div key={i} className={`h-3.5 ${w} rounded-full bg-[#E4DED2] dark:bg-[#26272A] motion-safe:animate-pulse`} />
                    ))}
                    <p className="pt-1 text-[12.5px] text-[#9B958C]">Reading today’s market news…</p>
                  </div>
                )}
                {sumState === 'error' && <p className="p-5 text-[13.5px] text-[#9B958C]">Couldn’t build the summary right now. Try again in a minute.</p>}
                {sumState === 'ok' && summary.items.map((item, i) => (
                  <div key={i} className={i ? 'border-t border-[#E4DED2] dark:border-[#26262A]' : ''}>
                    <button
                      type="button"
                      onClick={() => setOpenItem(openItem === i ? -1 : i)}
                      aria-expanded={openItem === i}
                      className="flex w-full items-center justify-between gap-4 px-5 py-3 text-left text-[15px] hover:bg-[#F6F3EE] dark:hover:bg-[#1C1C1E]"
                    >
                      {item.headline}
                      <ChevronDown size={16} className={`shrink-0 text-[#9B958C] transition-transform duration-200 ${openItem === i ? 'rotate-180' : ''}`} />
                    </button>
                    <div className={`grid transition-[grid-template-rows] duration-300 ease-out ${openItem === i ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
                      <div className="overflow-hidden">
                        <p className="px-5 pb-2 text-[14.5px] leading-relaxed text-[#6B6560] dark:text-[#9AA0A6]">{item.detail}</p>
                        <div className="flex flex-wrap gap-1.5 px-5 pb-4">
                          {item.sources.map((s) => (
                            <a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer" title={s.title}
                              className="rounded-md bg-[#F1EDE6] dark:bg-[#232325] px-2 py-0.5 text-[11.5px] text-[#6B6560] dark:text-[#9AA0A6] hover:text-[#1B1B1B] dark:hover:text-white">
                              {hostOf(s.url)}
                            </a>
                          ))}
                          <button type="button" onClick={() => ask(`Tell me more: ${item.headline}`)}
                            className="rounded-md px-2 py-0.5 text-[11.5px] text-[#423368] dark:text-[#B7A9E0] hover:bg-[#EFEAF6] dark:hover:bg-[#2A2438]">
                            Ask about this →
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* right column: watchlist */}
          <aside className="min-w-0">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-[15px] font-medium">Watchlist</h2>
              <span className="text-[12px] text-[#9B958C]">Search above to add</span>
            </div>
            <div className="overflow-hidden rounded-2xl border border-[#E4DED2] dark:border-[#26262A]">
              {!watchSymbols && <p className="p-4 text-[13px] text-[#9B958C]">Loading…</p>}
              {watchSymbols?.length === 0 && <p className="p-4 text-[13px] text-[#9B958C]">Your watchlist is empty. Search for a stock to add it.</p>}
              {watchSymbols?.map((sym, i) => {
                const q = watchQuotes.find((x) => x.symbol === sym)
                return (
                  <div key={sym} className={`group flex items-center gap-3 px-4 py-3 hover:bg-[#F6F3EE] dark:hover:bg-[#1C1C1E] ${i ? 'border-t border-[#E4DED2] dark:border-[#26262A]' : ''}`}>
                    <button type="button" onClick={() => ask(`How is ${q?.name || sym} (${sym}) doing today?`)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                      <Badge text={q?.name || sym} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14.5px]">{q?.name || sym}</span>
                        <span className="block truncate font-mono text-[11.5px] text-[#9B958C]">{sym.replace(/\.(NS|BO)$/, '')} · {q?.exchange || '…'}</span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="block text-[14px] tabular-nums">{q ? price(q) : '…'}</span>
                        <span className={`block text-[12.5px] tabular-nums ${tone(q?.changePercent)}`}>{q ? signed(q.changePercent, 2, '%') : ''}</span>
                      </span>
                    </button>
                    <button type="button" onClick={() => removeSymbol(sym)} aria-label={`Remove ${sym} from watchlist`} title="Remove from watchlist"
                      className="shrink-0 rounded-md p-1 text-[#B7791F] hover:bg-[#F1EDE6] dark:hover:bg-[#2A2A2C]">
                      <Star size={16} fill="currentColor" />
                    </button>
                  </div>
                )
              })}
            </div>
            <p className="mt-2 px-1 text-[11.5px] text-[#9B958C]">Prices from Yahoo Finance, may be delayed. Not investment advice.</p>
          </aside>
        </div>
      </main>

      {/* ask bar */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#FAF8F4] via-[#FAF8F4]/90 to-transparent px-5 pb-5 pt-10 dark:from-[#131314] dark:via-[#131314]/90">
        <form
          onSubmit={(e) => { e.preventDefault(); ask(question) }}
          className="pointer-events-auto mx-auto flex max-w-3xl items-center gap-2 rounded-2xl border border-[#E4DED2] dark:border-white/[0.06] bg-white dark:bg-[#1C1C1D] py-2 pl-5 pr-2 shadow-[0_20px_50px_-20px_rgba(0,0,0,0.5)]"
        >
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={regionInfo.ask}
            className="min-w-0 flex-1 bg-transparent py-2 text-[15.5px] outline-none placeholder:text-[#9B958C] dark:placeholder:text-[#5F6064]"
          />
          <button type="submit" disabled={!question.trim()} aria-label="Ask"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#1B1B1B] text-white disabled:opacity-30 dark:bg-[#E8E6E3] dark:text-[#131314]">
            <ArrowUp size={18} strokeWidth={2.2} />
          </button>
        </form>
      </div>
    </div>
  )
}

function AssetCard({ asset: a, onAsk }) {
  if (!a) {
    return <div className="h-[132px] rounded-2xl border border-[#E4DED2] dark:border-[#26262A] motion-safe:animate-pulse bg-[#F1EDE6]/50 dark:bg-[#1A1A1C]" />
  }
  const Arrow = (a.change ?? 0) >= 0 ? ArrowUpRight : ArrowDownRight
  return (
    <button
      type="button"
      onClick={() => onAsk(`Why is ${a.name} ${(a.change ?? 0) >= 0 ? 'up' : 'down'} today?`)}
      title={`Ask why ${a.name} moved`}
      className="overflow-hidden rounded-2xl border border-[#E4DED2] dark:border-[#26262A] text-left text-[#9B958C] transition-colors hover:border-[#8E7BBE]/60"
    >
      <div className="px-4 pt-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-[15px] text-[#1B1B1B] dark:text-[#E8E6E3]">{a.name}</span>
          <span className={`flex shrink-0 items-center text-[13.5px] tabular-nums ${tone(a.changePercent)}`}>
            <Arrow size={14} />{num(Math.abs(a.changePercent ?? 0))}%
          </span>
        </div>
        <div className="mt-0.5 flex items-center justify-between gap-2 text-[13px] tabular-nums text-[#6B6560] dark:text-[#9AA0A6]">
          <span>{price(a)}</span>
          <span>{signed(a.change)}</span>
        </div>
      </div>
      <Sparkline points={a.points} previousClose={a.previousClose} height={58} className="mt-2" />
    </button>
  )
}

function Badge({ text }) {
  let hue = 0
  for (const ch of text) hue = (hue * 31 + ch.charCodeAt(0)) % 360
  return (
    <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[13px] font-semibold text-white" style={{ background: `hsl(${hue} 40% 40%)` }}>
      {text.replace(/[^A-Za-z]/g, '').charAt(0).toUpperCase() || '#'}
    </span>
  )
}

function SymbolSearch({ onPick }) {
  const [q, setQ] = useState('')
  const [results, setResults] = useState([])
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false)
  const boxRef = useRef(null)

  useEffect(() => {
    const term = q.trim()
    if (!term) { setResults([]); return }
    setBusy(true)
    const t = setTimeout(() => {
      searchSymbols(term)
        .then((d) => setResults(d.results || []))
        .catch(() => setResults([]))
        .finally(() => setBusy(false))
    }, 250)
    return () => clearTimeout(t)
  }, [q])

  useEffect(() => {
    const close = (e) => { if (!boxRef.current?.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])

  const show = open && q.trim()
  const list = useMemo(() => results.slice(0, 8), [results])

  return (
    <div ref={boxRef} className="relative mx-auto w-full max-w-md">
      <label className="flex items-center gap-2 rounded-xl border border-[#E4DED2] dark:border-[#2E3033] bg-white dark:bg-[#1A1A1C] px-3 py-2">
        <Search size={16} className="shrink-0 text-[#9B958C]" />
        <input
          value={q}
          onChange={(e) => { setQ(e.target.value); setOpen(true) }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false) }}
          placeholder="Search for stocks, crypto, and more..."
          className="w-full bg-transparent text-[14px] outline-none placeholder:text-[#9B958C]"
        />
        {busy && <Loader2 size={14} className="shrink-0 animate-spin text-[#9B958C]" />}
      </label>
      {show && (
        <ul className="absolute inset-x-0 top-[calc(100%+6px)] z-40 overflow-hidden rounded-xl border border-[#E4DED2] dark:border-[#3C3F41] bg-white dark:bg-[#232325] py-1 shadow-[0_12px_32px_rgba(0,0,0,0.3)]">
          {!busy && !list.length && <li className="px-4 py-2.5 text-[13px] text-[#9B958C]">No matches</li>}
          {list.map((r) => (
            <li key={r.symbol}>
              <button
                type="button"
                onClick={() => { onPick(r); setQ(''); setOpen(false) }}
                className="flex w-full items-center gap-3 px-4 py-2 text-left hover:bg-[#F1EDE6] dark:hover:bg-[#2F2F31]"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px]">{r.name}</span>
                  <span className="block font-mono text-[11.5px] text-[#9B958C]">{r.symbol} · {r.exchange} · {r.type}</span>
                </span>
                <span className="flex shrink-0 items-center gap-1 text-[12px] text-[#423368] dark:text-[#B7A9E0]"><Plus size={13} /> Watch</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
