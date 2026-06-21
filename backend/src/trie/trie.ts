import { TrieNode, Suggestion, QueryRecord } from './types.js'
import { config } from '../config.js'

export class Trie {
  root: TrieNode

  constructor() {
    this.root = this.createNode()
  }

  private createNode(): TrieNode {
    return {
      children: new Map(),
      isTerminal: false,
      topSuggestions: [],
    }
  }

  insertQuery(query: string, totalCount: number, recentCount: number): void {
    const score = this.computeScore(totalCount, recentCount)
    const suggestion: Suggestion = { query, totalCount, recentCount, score }
    const lowerQuery = query.toLowerCase()
    let node = this.root

    this.updateTopSuggestions(node, suggestion)

    for (let i = 0; i < lowerQuery.length; i++) {
      const char = lowerQuery[i]
      if (!node.children.has(char)) {
        node.children.set(char, this.createNode())
      }
      node = node.children.get(char)!
      this.updateTopSuggestions(node, suggestion)
    }

    node.isTerminal = true
  }

  private updateTopSuggestions(node: TrieNode, suggestion: Suggestion): void {
    const existing = node.topSuggestions.find(s => s.query === suggestion.query)
    if (existing) {
      existing.totalCount = suggestion.totalCount
      existing.recentCount = suggestion.recentCount
      existing.score = suggestion.score
    } else {
      node.topSuggestions.push(suggestion)
    }
    node.topSuggestions.sort((a, b) => b.score - a.score)
    if (node.topSuggestions.length > 10) {
      node.topSuggestions.length = 10
    }
  }

  getSuggestions(prefix: string): Suggestion[] {
    const lowerPrefix = prefix.toLowerCase()
    let node = this.root

    for (let i = 0; i < lowerPrefix.length; i++) {
      const char = lowerPrefix[i]
      if (!node.children.has(char)) {
        return []
      }
      node = node.children.get(char)!
    }

    return node.topSuggestions
  }

  updateQueryIncrement(query: string, increment: number): void {
    const lowerQuery = query.toLowerCase()
    let node = this.root

    for (let i = 0; i < lowerQuery.length; i++) {
      const char = lowerQuery[i]
      if (!node.children.has(char)) {
        return
      }
      node = node.children.get(char)!
    }

    if (!node.isTerminal) return

    for (const s of node.topSuggestions) {
      if (s.query === query) {
        s.totalCount += increment
        s.recentCount += increment
        s.score = this.computeScore(s.totalCount, s.recentCount)
        break
      }
    }

    this.recomputeAllParentTopSuggestions(query)
  }

  private recomputeAllParentTopSuggestions(query: string): void {
    const lowerQuery = query.toLowerCase()
    const path: Map<string, TrieNode>[] = []
    let node = this.root
    path.push(node.children)

    for (let i = 0; i < lowerQuery.length; i++) {
      const char = lowerQuery[i]
      const nextNode = node.children.get(char)
      if (!nextNode) return
      node = nextNode
      path.push(node.children)
    }

    const allSuggestions: Suggestion[] = []
    this.collectAllSuggestions(this.root, allSuggestions)
    const sorted = allSuggestions.sort((a, b) => b.score - a.score)
    const top10 = sorted.slice(0, 10)

    node = this.root
    for (let i = 0; i < lowerQuery.length; i++) {
      node.topSuggestions = top10.slice()
      const char = lowerQuery[i]
      node = node.children.get(char)!
    }
    node.topSuggestions = top10.slice()
  }

  private collectAllSuggestions(node: TrieNode, acc: Suggestion[]): void {
    if (node.isTerminal) {
      for (const s of node.topSuggestions) {
        if (!acc.find(x => x.query === s.query)) {
          acc.push(s)
        }
      }
    }
    for (const child of node.children.values()) {
      this.collectAllSuggestions(child, acc)
    }
  }

  updateSuggestionCounts(query: string, totalCount: number, recentCount: number): void {
    const score = this.computeScore(totalCount, recentCount)
    const suggestion: Suggestion = { query, totalCount, recentCount, score }
    const lowerQuery = query.toLowerCase()
    let node = this.root
    this.updateTopSuggestions(node, suggestion)

    for (let i = 0; i < lowerQuery.length; i++) {
      const char = lowerQuery[i]
      if (!node.children.has(char)) {
        return
      }
      node = node.children.get(char)!
      this.updateTopSuggestions(node, suggestion)
    }

    node.isTerminal = true
  }

  private computeScore(totalCount: number, recentCount: number): number {
    if (config.ranking.mode === 'historical') {
      return totalCount
    }
    return totalCount + recentCount * config.ranking.trendingMultiplier
  }

  getAllTerminalSuggestions(): Suggestion[] {
    const result: Suggestion[] = []
    this.collectAllSuggestions(this.root, result)
    return result
  }
}
