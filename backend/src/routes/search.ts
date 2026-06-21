import { FastifyInstance } from 'fastify'
import { SearchBuffer } from '../batch/searchBuffer.js'
import { MetricsService } from '../metrics/metricsService.js'

export function searchRoute(app: FastifyInstance, searchBuffer: SearchBuffer, metrics: MetricsService): void {
  app.post('/search', async (request, reply) => {
    const { query } = request.body as { query?: string }

    if (!query || query.trim().length === 0) {
      return reply.status(400).send({ error: 'query is required' })
    }

    metrics.recordSearch()
    searchBuffer.addSearch(query.trim())

    return reply.send({ message: 'Searched' })
  })
}
