import React from 'react'

interface SearchInputProps {
  query: string
  onQueryChange: (query: string) => void
  onKeyDown: (e: React.KeyboardEvent) => void
  onSearch: () => void
  isLoading: boolean
}

export function SearchInput({ query, onQueryChange, onKeyDown, onSearch, isLoading }: SearchInputProps) {
  return (
    <div className="flex gap-2">
      <div className="relative flex-1">
        <input
          type="text"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Search..."
          className="w-full px-4 py-3 bg-gray-800 border border-gray-700 rounded-lg
                     text-gray-100 placeholder-gray-500 focus:outline-none focus:border-blue-500
                     focus:ring-1 focus:ring-blue-500 transition-colors"
          autoFocus
        />
        {isLoading && (
          <div className="absolute right-3 top-1/2 -translate-y-1/2">
            <div className="w-5 h-5 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
          </div>
        )}
      </div>
      <button
        onClick={onSearch}
        disabled={!query.trim()}
        className="px-6 py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-700
                   disabled:text-gray-500 rounded-lg font-medium transition-colors"
      >
        Search
      </button>
    </div>
  )
}
