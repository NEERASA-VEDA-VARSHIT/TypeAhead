export interface Suggestion {
  query: string
  totalCount: number
  recentCount: number
  score: number
}

export interface SuggestResponse {
  prefix: string
  suggestions: Suggestion[]
  cacheHit: boolean
  cacheNode: string | null
}

export interface TrendingResponse {
  trending: Suggestion[]
}

export interface MetricsResponse {
  totalSearches: number
  suggestRequests: number
  cacheHits: number
  cacheMisses: number
  cacheHitRate: string
  batchFlushes: number
  databaseWrites: number
  queriesFlushed: number
}

export async function fetchSuggestions(prefix: string): Promise<SuggestResponse> {
  const res = await fetch('/suggest?q=' + encodeURIComponent(prefix))
  if (!res.ok) throw new Error('Failed to fetch suggestions')
  return res.json()
}

export async function submitSearch(query: string): Promise<void> {
  const res = await fetch('/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
  })
  if (!res.ok) throw new Error('Failed to submit search')
}

export async function fetchTrending(): Promise<TrendingResponse> {
  const res = await fetch('/trending')
  if (!res.ok) throw new Error('Failed to fetch trending')
  return res.json()
}

export async function fetchMetrics(): Promise<MetricsResponse> {
  const res = await fetch('/metrics')
  if (!res.ok) throw new Error('Failed to fetch metrics')
  return res.json()
}
