import { Trie } from '../trie/trie.js'
import { CacheService } from '../cache/cacheService.js'
import { batchUpsertQueries } from '../db/sqlite.js'
import { MetricsService } from '../metrics/metricsService.js'

export class SearchBuffer {
  private buffer: Map<string, number> = new Map()
  private trie: Trie
  private cacheService: CacheService
  private metrics: MetricsService
  private flushTimer: ReturnType<typeof setInterval> | null = null
  private readonly flushIntervalMs: number
  private readonly maxBufferSize: number

  constructor(
    trie: Trie,
    cacheService: CacheService,
    metrics: MetricsService,
    flushIntervalMs: number = 10000,
    maxBufferSize: number = 1000,
  ) {
    this.trie = trie
    this.cacheService = cacheService
    this.metrics = metrics
    this.flushIntervalMs = flushIntervalMs
    this.maxBufferSize = maxBufferSize
  }

  addSearch(query: string): void {
    const current = this.buffer.get(query) ?? 0
    this.buffer.set(query, current + 1)

    if (this.buffer.size >= this.maxBufferSize) {
      this.flush()
    }
  }

  start(): void {
    this.flushTimer = setInterval(() => {
      this.flush()
    }, this.flushIntervalMs)
  }

  stop(): void {
    if (this.flushTimer) {
      clearInterval(this.flushTimer)
      this.flushTimer = null
    }
  }

  flush(): void {
    if (this.buffer.size === 0) return

    const queriesToFlush = new Map(this.buffer)
    this.buffer.clear()

    this.metrics.recordBatchFlush()

    const aggregatedCounts = new Map<string, number>()
    for (const [query, count] of queriesToFlush) {
      aggregatedCounts.set(query, (aggregatedCounts.get(query) ?? 0) + count)
    }

    const totalQueriesFlushed = aggregatedCounts.size
    const totalAggregated = Array.from(aggregatedCounts.values()).reduce((a, b) => a + b, 0)

    const records = Array.from(aggregatedCounts.entries()).map(([query, count]) => ({
      query,
      totalCount: count,
      recentCount: count,
    }))

    const dbWrites = batchUpsertQueries(records)
    this.metrics.recordDatabaseWrites(dbWrites)

    for (const { query, totalCount, recentCount } of records) {
      this.trie.updateSuggestionCounts(query, totalCount, recentCount)
    }

    const allPrefixes = new Set<string>()
    for (const query of aggregatedCounts.keys()) {
      const prefixes = this.generatePrefixes(query)
      for (const p of prefixes) {
        allPrefixes.add(p)
      }
    }

    this.cacheService.invalidatePrefixes(Array.from(allPrefixes))

    this.metrics.recordQueriesFlushed(totalQueriesFlushed)

    console.log(
      'Batch flush: ' + totalQueriesFlushed + ' queries, ' +
      totalAggregated + ' total searches, ' +
      dbWrites + ' DB writes (saved ' + (totalAggregated - dbWrites) + ' writes)'
    )
  }

  private generatePrefixes(query: string): string[] {
    const prefixes: string[] = []
    const lower = query.toLowerCase()
    for (let i = 1; i <= lower.length; i++) {
      prefixes.push(lower.substring(0, i))
    }
    return prefixes
  }
}
