import { tavily as Tavily } from "@tavily/core";

const tavily = Tavily({ apiKey: process.env.TAVILY_API_KEY });

// Discover feeds. Each is a live Tavily news search (last 3 days).
export const NEWS_CATEGORIES = {
  top: { label: "Top stories", query: "top headlines today", topic: "news" },
  tech: { label: "Tech", query: "latest technology and AI news", topic: "news" },
  finance: { label: "Finance", query: "stock market and economy news today", topic: "finance" },
  science: { label: "Science", query: "latest science discoveries news", topic: "news" },
};

const TTL_MS = 10 * 60 * 1000; // re-fetch a feed at most every 10 minutes
const cache = new Map(); // category -> { at, items }

export async function getNews(category) {
  const cfg = NEWS_CATEGORIES[category];
  if (!cfg) throw Object.assign(new Error("Unknown category"), { status: 400 });

  const hit = cache.get(category);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.items;

  const res = await tavily.search(cfg.query, {
    topic: cfg.topic,
    days: 3,
    maxResults: 12,
    searchDepth: "basic",
  });

  const items = (res.results || [])
    .filter((r) => r?.url && r?.title)
    .map((r) => ({
      title: r.title,
      url: r.url,
      snippet: String(r.content || "").replace(/\s+/g, " ").trim().slice(0, 280),
      publishedDate: r.publishedDate || null,
    }));

  cache.set(category, { at: Date.now(), items });
  return items;
}
