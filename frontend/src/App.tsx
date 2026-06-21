import { useTypeahead } from './hooks/useTypeahead'
import { SearchInput } from './components/SearchInput'
import { Suggestions } from './components/Suggestions'
import { Trending } from './components/Trending'

export default function App() {
  const {
    query,
    setQuery,
    suggestions,
    isLoading,
    error,
    selectedIndex,
    cacheInfo,
    handleSearch,
    handleKeyDown,
  } = useTypeahead()

  return (
    <div className="min-h-screen bg-gray-900">
      <div className="max-w-2xl mx-auto px-4 py-16">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-white mb-2">Search Typeahead</h1>
          <p className="text-gray-400">
            Trie-based autocomplete with Redis caching
          </p>
        </div>

        <div className="relative">
          <SearchInput
            query={query}
            onQueryChange={setQuery}
            onKeyDown={handleKeyDown}
            onSearch={() => handleSearch()}
            isLoading={isLoading}
          />

          {error && (
            <div className="mt-2 p-3 bg-red-900/50 border border-red-700 rounded-lg text-red-300 text-sm">
              {error}
            </div>
          )}

          <Suggestions
            suggestions={suggestions}
            selectedIndex={selectedIndex}
            cacheInfo={cacheInfo}
            onSelect={(q) => {
              setQuery(q)
              handleSearch(q)
            }}
            onHover={(i) => {}}
          />
        </div>

        <Trending onSelect={(q) => {
          setQuery(q)
          handleSearch(q)
        }} />
      </div>
    </div>
  )
}
