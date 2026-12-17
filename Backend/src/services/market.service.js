import { tavily as Tavily } from "@tavily/core";
import { completeText } from "./ai.service.js";

// Market data comes from Yahoo Finance's public chart/search endpoints (no key).
// They're unofficial: fine for a learning project, not for production use.
const YF = "https://query1.finance.yahoo.com";
const HEADERS = { "User-Agent": "Mozilla/5.0", Accept: "application/json" };

export const REGIONS = {
  IN: {
    label: "India Markets",
    assets: [
      { symbol: "^NSEI", name: "NIFTY 50" },
      { symbol: "^BSESN", name: "S&P BSE Sensex" },
      { symbol: "^NSEBANK", name: "Nifty Bank" },
      { symbol: "BTC-USD", name: "Bitcoin" },
    ],
    watchlist: ["RELIANCE.NS", "HDFCBANK.NS", "TATATECH.NS", "INFY.NS", "TCS.NS"],
    newsQuery: "Indian stock market Sensex Nifty today",
  },
  US: {
    label: "US Markets",
    assets: [
      { symbol: "^GSPC", name: "S&P 500" },
      { symbol: "^IXIC", name: "Nasdaq" },
      { symbol: "^DJI", name: "Dow Jones" },
      { symbol: "BTC-USD", name: "Bitcoin" },
    ],
    watchlist: ["AAPL", "NVDA", "MSFT", "TSLA", "AMZN"],
    newsQuery: "US stock market S&P 500 Nasdaq today",
  },
  CRYPTO: {
    label: "Crypto",
    assets: [
      { symbol: "BTC-USD", name: "Bitcoin" },
      { symbol: "ETH-USD", name: "Ethereum" },
      { symbol: "SOL-USD", name: "Solana" },
      { symbol: "XRP-USD", name: "XRP" },
    ],
    watchlist: ["BNB-USD", "DOGE-USD", "ADA-USD", "AVAX-USD", "LINK-USD"],
    newsQuery: "cryptocurrency market bitcoin ethereum today",
  },
};

// ---- tiny TTL cache ---------------------------------------------------------
const cache = new Map();
async function cached(key, ttlMs, fn) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.value;
  if (hit?.pending) return hit.pending;
  const pending = fn();
  cache.set(key, { ...hit, pending });
  try {
    const value = await pending;
    cache.set(key, { at: Date.now(), value });
    return value;
  } catch (e) {
    if (hit?.value !== undefined) { cache.set(key, hit); return hit.value; } // serve stale on error
    cache.delete(key);
    throw e;
  }
}

async function getJson(url) {
  const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`Yahoo ${res.status}`);
  return res.json();
}

// ---- quotes -----------------------------------------------------------------
export function getQuote(symbol, name) {
  return cached(`q:${symbol}`, 60_000, async () => {
    const data = await getJson(`${YF}/v8/finance/chart/${encodeURIComponent(symbol)}?range=1d&interval=5m`);
    const r = data?.chart?.result?.[0];
    if (!r) throw new Error(`No data for ${symbol}`);
    const m = r.meta;
    const closes = r.indicators?.quote?.[0]?.close || [];
    const points = (r.timestamp || [])
      .map((t, i) => [t * 1000, closes[i]])
      .filter(([, c]) => typeof c === "number");

    const price = m.regularMarketPrice ?? points.at(-1)?.[1] ?? null;
    const prev = m.chartPreviousClose ?? m.previousClose ?? null;
    const change = price != null && prev != null ? price - prev : null;
    const reg = m.currentTradingPeriod?.regular;
    const now = Date.now() / 1000;

    return {
      symbol: m.symbol,
      name: name || m.longName || m.shortName || m.symbol,
      exchange: m.fullExchangeName || m.exchangeName || "",
      currency: m.currency || "",
      type: m.instrumentType || "",
      price,
      previousClose: prev,
      change,
      changePercent: change != null && prev ? (change / prev) * 100 : null,
      marketTime: m.regularMarketTime ? m.regularMarketTime * 1000 : null,
      timezone: m.exchangeTimezoneName || "UTC",
      // crypto trades 24/7; otherwise use the exchange's regular session
      marketOpen: m.instrumentType === "CRYPTOCURRENCY" ? true : !!(reg && now >= reg.start && now < reg.end),
      points,
    };
  });
}

export async function getQuotes(list) {
  const settled = await Promise.allSettled(list.map((a) => (typeof a === "string" ? getQuote(a) : getQuote(a.symbol, a.name))));
  return settled.filter((s) => s.status === "fulfilled").map((s) => s.value);
}

export async function searchSymbols(q) {
  return cached(`s:${q.toLowerCase()}`, 10 * 60_000, async () => {
    const data = await getJson(`${YF}/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=8&newsCount=0`);
    return (data?.quotes || [])
      .filter((x) => x.symbol && ["EQUITY", "INDEX", "CRYPTOCURRENCY", "ETF"].includes(x.quoteType))
      .map((x) => ({
        symbol: x.symbol,
        name: x.longname || x.shortname || x.symbol,
        exchange: x.exchDisp || x.exchange || "",
        type: x.typeDisp || x.quoteType,
      }));
  });
}

export async function getOverview(regionId) {
  const region = REGIONS[regionId];
  if (!region) throw Object.assign(new Error("Unknown region"), { status: 400 });
  const assets = await getQuotes(region.assets);
  // the region's own exchange decides open/closed (not bitcoin)
  const primary = assets.find((a) => a.type !== "CRYPTOCURRENCY") || assets[0];
  const moves = assets.filter((a) => a.changePercent != null).map((a) => a.changePercent);
  const up = moves.filter((x) => x > 0).length;
  return {
    region: regionId,
    label: region.label,
    assets,
    defaultWatchlist: region.watchlist,
    marketOpen: primary?.marketOpen ?? false,
    timezone: primary?.timezone || "UTC",
    // simple, transparent sentiment: share of the headline assets that are up today
    sentiment: !moves.length ? null : up / moves.length >= 0.75 ? "Bullish" : up / moves.length <= 0.25 ? "Bearish" : "Mixed",
    asOf: Date.now(),
  };
}

// ---- AI market summary (grounded in real finance news) ----------------------
const tavily = Tavily({ apiKey: process.env.TAVILY_API_KEY });

const fmtMove = (a) =>
  `${a.name}: ${a.price?.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${a.currency} ` +
  `(${a.change >= 0 ? "+" : ""}${a.change?.toFixed(2)}, ${a.changePercent >= 0 ? "+" : ""}${a.changePercent?.toFixed(2)}%)`;

export function getSummary(regionId) {
  const region = REGIONS[regionId];
  if (!region) throw Object.assign(new Error("Unknown region"), { status: 400 });

  return cached(`sum:${regionId}`, 15 * 60_000, async () => {
    const [overview, news] = await Promise.all([
      getOverview(regionId),
      tavily.search(region.newsQuery, { topic: regionId === "CRYPTO" ? "news" : "finance", days: 2, maxResults: 8 }),
    ]);
    const articles = (news.results || []).map((r, i) => `[${i + 1}] ${r.title}\n${String(r.content || "").slice(0, 700)}\nURL: ${r.url}`);

    const prompt = `You write a short market summary for a finance dashboard (${region.label}).
Live index moves:
${overview.assets.map(fmtMove).join("\n")}

News articles:
${articles.join("\n\n")}

Write 5 to 7 items. Each item: a punchy headline (max 10 words) and a 1-2 sentence detail.
Only use facts from the moves and articles above. Do not invent numbers.
Return ONLY JSON: [{"headline": "...", "detail": "...", "sources": [article numbers]}]`;

    const raw = await completeText(prompt);
    const json = raw.slice(raw.indexOf("["), raw.lastIndexOf("]") + 1);
    const items = JSON.parse(json)
      .filter((x) => x?.headline && x?.detail)
      .slice(0, 7)
      .map((x) => ({
        headline: String(x.headline),
        detail: String(x.detail),
        sources: (x.sources || [])
          .map((n) => news.results?.[n - 1])
          .filter(Boolean)
          .map((r) => ({ title: r.title, url: r.url })),
      }));
    return { region: regionId, items, updatedAt: Date.now() };
  });
}

// Live numbers handed to the AI when someone asks a markets question.
export async function marketContext(regionId) {
  const ov = await getOverview(REGIONS[regionId] ? regionId : "IN");
  const when = new Date(ov.asOf).toLocaleString("en-US", { timeZone: ov.timezone, dateStyle: "medium", timeStyle: "short" });
  return `Live market snapshot (${ov.label}, ${when} ${ov.timezone}, markets ${ov.marketOpen ? "open" : "closed"}):
${ov.assets.map((a) => `- ${fmtMove(a)}`).join("\n")}
Use these numbers for current levels. For news, reasons or other tickers, use searchInternet.`;
}
