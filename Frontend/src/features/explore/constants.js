// Discover news feeds (ids must match Backend/src/services/news.service.js)
export const NEWS_TABS = [
  { id: 'top', label: 'Top stories' },
  { id: 'tech', label: 'Tech' },
  { id: 'finance', label: 'Finance' },
  { id: 'science', label: 'Science' },
]

export const timeAgo = (date) => {
  if (!date) return ''
  const s = (Date.now() - new Date(date).getTime()) / 1000
  if (Number.isNaN(s)) return ''
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))}m ago`
  if (s < 86400) return `${Math.round(s / 3600)}h ago`
  return `${Math.round(s / 86400)}d ago`
}
