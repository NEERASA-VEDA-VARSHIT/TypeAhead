import { config } from '../config.js'
import { Trie } from '../trie/trie.js'
import { Suggestion } from '../trie/types.js'
import { loadAllQueries, getTrendingQueries as getDbTrending } from '../db/sqlite.js'
import { QueryRecord } from '../trie/types.js'

export class RankingService {
  private trie: Trie
  private decayTimer: ReturnType<typeof setInterval> | null = null

  constructor(trie: Trie) {
    this.trie = trie
  }

  startDecay(): void {
    this.decayTimer = setInterval(() => {
      this.applyDecay()
    }, config.ranking.decayIntervalMs)
  }

  stopDecay(): void {
    if (this.decayTimer) {
      clearInterval(this.decayTimer)
      this.decayTimer = null
    }
  }

  private applyDecay(): void {
    const records = loadAllQueries()
    for (const record of records) {
      const newRecentCount = Math.floor(record.recentCount * config.ranking.decayRate)
      this.trie.updateSuggestionCounts(record.query, record.totalCount, newRecentCount)
    }
    console.log('Decay applied: recentCount *= ' + config.ranking.decayRate + ' for ' + records.length + ' queries')
  }

  getTrending(limit: number = 10): Suggestion[] {
    const records = getDbTrending(limit)
    return records.map(r => ({
      query: r.query,
      totalCount: r.totalCount,
      recentCount: r.recentCount,
      score: r.totalCount + r.recentCount * config.ranking.trendingMultiplier,
    }))
  }

  getHistoricalTop(limit: number = 10): Suggestion[] {
    const all = this.trie.getAllTerminalSuggestions()
    all.sort((a, b) => b.totalCount - a.totalCount)
    return all.slice(0, limit)
  }
}
