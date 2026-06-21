export interface Suggestion {
  query: string
  totalCount: number
  recentCount: number
  score: number
}

export interface QueryRecord {
  query: string
  totalCount: number
  recentCount: number
}

export interface TrieNode {
  children: Map<string, TrieNode>
  isTerminal: boolean
  topSuggestions: Suggestion[]
}
