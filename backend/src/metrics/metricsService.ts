export class MetricsService {
  private totalSearches = 0
  private suggestRequests = 0
  private cacheHits = 0
  private cacheMisses = 0
  private batchFlushes = 0
  private databaseWrites = 0
  private queriesFlushed = 0

  recordSearch(): void {
    this.totalSearches++
  }

  recordSuggestRequest(): void {
    this.suggestRequests++
  }

  recordCacheHit(): void {
    this.cacheHits++
  }

  recordCacheMiss(): void {
    this.cacheMisses++
  }

  recordBatchFlush(): void {
    this.batchFlushes++
  }

  recordDatabaseWrites(count: number): void {
    this.databaseWrites += count
  }

  recordQueriesFlushed(count: number): void {
    this.queriesFlushed += count
  }

  getMetrics(): Record<string, number | string> {
    const totalRequests = this.cacheHits + this.cacheMisses
    return {
      totalSearches: this.totalSearches,
      suggestRequests: this.suggestRequests,
      cacheHits: this.cacheHits,
      cacheMisses: this.cacheMisses,
      cacheHitRate: totalRequests > 0 ? ((this.cacheHits / totalRequests) * 100).toFixed(2) + '%' : '0%',
      batchFlushes: this.batchFlushes,
      databaseWrites: this.databaseWrites,
      queriesFlushed: this.queriesFlushed,
    }
  }
}
