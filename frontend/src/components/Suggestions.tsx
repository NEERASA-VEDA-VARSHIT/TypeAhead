import { Suggestion } from '../api/api'

interface SuggestionsProps {
  suggestions: Suggestion[]
  selectedIndex: number
  cacheInfo: { hit: boolean; node: string | null } | null
  onSelect: (query: string) => void
  onHover: (index: number) => void
}

export function Suggestions({ suggestions, selectedIndex, cacheInfo, onSelect, onHover }: SuggestionsProps) {
  if (suggestions.length === 0) return null

  return (
    <div className="mt-2 bg-gray-800 border border-gray-700 rounded-lg overflow-hidden shadow-xl">
      {cacheInfo && (
        <div className="px-4 py-2 text-xs text-gray-500 border-b border-gray-700 flex gap-4">
          <span>Cache: {cacheInfo.hit ? 'HIT' : 'MISS'}</span>
          {cacheInfo.node && <span>Node: {cacheInfo.node}</span>}
        </div>
      )}
      <ul>
        {suggestions.map((s, i) => (
          <li
            key={s.query}
            className={`px-4 py-3 cursor-pointer flex items-center justify-between
                        transition-colors ${
                          i === selectedIndex
                            ? 'bg-blue-600/30 text-white'
                            : 'hover:bg-gray-700/50'
                        }`}
            onClick={() => onSelect(s.query)}
            onMouseEnter={() => onHover(i)}
          >
            <span className="font-medium">{s.query}</span>
            <div className="flex items-center gap-3 text-xs text-gray-400">
              <span title="Total Count">{s.totalCount.toLocaleString()}</span>
              <span title="Recent Count">+{s.recentCount.toLocaleString()}</span>
              <span title="Score" className="text-blue-400 font-mono">
                {s.score.toLocaleString()}
              </span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
