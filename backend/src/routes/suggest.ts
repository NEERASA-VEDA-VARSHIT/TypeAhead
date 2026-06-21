import { FastifyInstance } from 'fastify'
import { CacheService } from '../cache/cacheService.js'
import { MetricsService } from '../metrics/metricsService.js'

export function suggestRoute(app: FastifyInstance, cacheService: CacheService, metrics: MetricsService): void {
  app.get('/suggest', async (request, reply) => {
    const { q } = request.query as { q?: string }

    if (!q || q.trim().length === 0) {
      return reply.send({ suggestions: [] })
    }

    metrics.recordSuggestRequest()

    const result = await cacheService.getSuggestions(q.trim())

    if (result.cacheHit) {
      metrics.recordCacheHit()
    } else {
      metrics.recordCacheMiss()
    }

    return reply.send({
      prefix: q.trim(),
      suggestions: result.suggestions,
      cacheHit: result.cacheHit,
      cacheNode: result.node,
    })
  })
}
