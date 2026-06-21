import { FastifyInstance } from 'fastify'
import { MetricsService } from '../metrics/metricsService.js'

export function metricsRoute(app: FastifyInstance, metrics: MetricsService): void {
  app.get('/metrics', async (_request, reply) => {
    return reply.send(metrics.getMetrics())
  })
}
