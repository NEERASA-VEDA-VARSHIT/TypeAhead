import { FastifyInstance } from 'fastify'
import { CacheService } from '../cache/cacheService.js'

export function cacheDebugRoute(app: FastifyInstance, cacheService: CacheService): void {
  app.get('/cache/debug', async (request, reply) => {
    const { prefix } = request.query as { prefix?: string }

    if (!prefix || prefix.trim().length === 0) {
      return reply.status(400).send({ error: 'prefix is required' })
    }

    const result = await cacheService.getSuggestions(prefix.trim())

    const hashRing = cacheService.getHashRingInfo()
    const nodes = hashRing.getNodes()

    return reply.send({
      prefix: prefix.trim(),
      node: result.node,
      cacheHit: result.cacheHit,
      suggestions: result.suggestions,
      hashRing: {
        nodes: nodes.map(n => n.name),
        virtualNodesPerNode: 100,
        totalNodes: nodes.length,
      },
    })
  })
}
