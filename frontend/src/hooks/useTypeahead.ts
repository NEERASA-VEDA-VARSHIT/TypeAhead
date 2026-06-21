import { useState, useEffect, useCallback, useRef } from 'react'
import { useDebounce } from './useDebounce'
import { fetchSuggestions, submitSearch, Suggestion } from '../api/api'

export function useTypeahead() {
  const [query, setQuery] = useState('')
  const [suggestions, setSuggestions] = useState<Suggestion[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [selectedIndex, setSelectedIndex] = useState(-1)
  const [cacheInfo, setCacheInfo] = useState<{ hit: boolean; node: string | null } | null>(null)

  const debouncedQuery = useDebounce(query, 300)
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    if (!debouncedQuery.trim()) {
      setSuggestions([])
      setCacheInfo(null)
      return
    }

    setIsLoading(true)
    setError(null)

    fetchSuggestions(debouncedQuery)
      .then((data) => {
        setSuggestions(data.suggestions)
        setCacheInfo({ hit: data.cacheHit, node: data.cacheNode })
        setSelectedIndex(-1)
        setIsLoading(false)
      })
      .catch((err) => {
        setError(err.message)
        setIsLoading(false)
      })

    return () => {
      if (abortRef.current) {
        abortRef.current.abort()
      }
    }
  }, [debouncedQuery])

  const handleSearch = useCallback(async (q?: string) => {
    const searchQuery = q ?? query
    if (!searchQuery.trim()) return

    try {
      await submitSearch(searchQuery)
    } catch (err: any) {
      setError(err.message)
    }
  }, [query])

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setSelectedIndex(prev => Math.min(prev + 1, suggestions.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setSelectedIndex(prev => Math.max(prev - 1, -1))
    } else if (e.key === 'Enter') {
      if (selectedIndex >= 0 && suggestions[selectedIndex]) {
        const selected = suggestions[selectedIndex].query
        setQuery(selected)
        handleSearch(selected)
        setSuggestions([])
      } else {
        handleSearch()
        setSuggestions([])
      }
    } else if (e.key === 'Escape') {
      setSuggestions([])
      setSelectedIndex(-1)
    }
  }, [selectedIndex, suggestions, handleSearch])

  return {
    query,
    setQuery,
    suggestions,
    isLoading,
    error,
    selectedIndex,
    cacheInfo,
    handleSearch,
    handleKeyDown,
  }
}
