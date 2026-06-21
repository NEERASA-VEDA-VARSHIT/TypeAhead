import { useEffect, useState } from 'react'
import { fetchTrending, Suggestion } from '../api/api'

interface TrendingProps {
  onSelect: (query: string) => void
}

export function Trending({ onSelect }: TrendingProps) {
  const [trending, setTrending] = useState<Suggestion[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetchTrending()
      .then((data) => {
        setTrending(data.trending)
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }, [])

  if (loading) {
    return (
      <div className="mt-8">
        <h2 className="text-lg font-semibold text-gray-400 mb-3">Trending Searches</h2>
        <div className="animate-pulse space-y-2">
          {[...Array(5)].map((_, i) => (
            <div key={i} className="h-10 bg-gray-800 rounded" />
          ))}
        </div>
      </div>
    )
  }

  if (trending.length === 0) return null

  return (
    <div className="mt-8">
      <h2 className="text-lg font-semibold text-gray-400 mb-3">Trending Searches</h2>
      <div className="bg-gray-800 border border-gray-700 rounded-lg overflow-hidden">
        {trending.map((s, i) => (
          <div
            key={s.query}
            className="px-4 py-3 flex items-center justify-between hover:bg-gray-700/50
                       cursor-pointer transition-colors"
            onClick={() => onSelect(s.query)}
          >
            <div className="flex items-center gap-3">
              <span className="text-gray-500 font-mono w-6 text-right">{i + 1}</span>
              <span className="font-medium">{s.query}</span>
            </div>
            <div className="flex items-center gap-4 text-xs text-gray-400">
              <span className="text-green-400" title="Trending score">
                {s.score.toLocaleString()}
              </span>
              <span title="Total searches">{s.totalCount.toLocaleString()}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
