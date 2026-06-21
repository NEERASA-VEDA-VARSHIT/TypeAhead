import { FastifyInstance } from 'fastify'
import { RankingService } from '../ranking/rankingService.js'
import { Trie } from '../trie/trie.js'

export function trendingRoute(app: FastifyInstance, rankingService: RankingService, trie: Trie): void {
  app.get('/trending', async (_request, reply) => {
    const all = trie.getAllTerminalSuggestions()
    all.sort((a, b) => b.score - a.score)
    const top10 = all.slice(0, 10)

    return reply.send({
      trending: top10.map(s => ({
        query: s.query,
        totalCount: s.totalCount,
        recentCount: s.recentCount,
        score: s.score,
      })),
    })
  })
}
