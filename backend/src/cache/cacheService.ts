import { ConsistentHashRing, RedisNodeInfo } from './consistentHash.js'
import { RedisClient } from './redisClient.js'
import { config } from '../config.js'
import { Trie } from '../trie/trie.js'
import { Suggestion } from '../trie/types.js'

export class CacheService {
  private hashRing: ConsistentHashRing
  private redisClient: RedisClient
  private trie: Trie

  constructor(trie: Trie, nodes: RedisNodeInfo[]) {
    this.trie = trie
    this.hashRing = new ConsistentHashRing(config.redis.virtualNodesPerNode)
    this.redisClient = new RedisClient()

    for (const node of nodes) {
      this.hashRing.addNode(node)
      this.redisClient.addNode(node)
    }
  }

  async getSuggestions(prefix: string): Promise<{ suggestions: Suggestion[]; node: string | null; cacheHit: boolean }> {
    const ringInfo = this.hashRing.getNodeForKey(prefix)
    if (!ringInfo.node) {
      const suggestions = this.trie.getSuggestions(prefix)
      return { suggestions, node: null, cacheHit: false }
    }

    const nodeName = ringInfo.node.name
    const cached = await this.redisClient.get(nodeName, prefix)

    if (cached) {
      try {
        const suggestions = JSON.parse(cached) as Suggestion[]
        return { suggestions, node: nodeName, cacheHit: true }
      } catch {
        // invalid JSON, treat as miss
      }
    }

    const suggestions = this.trie.getSuggestions(prefix)
    try {
      await this.redisClient.set(nodeName, prefix, JSON.stringify(suggestions), config.redis.ttl)
    } catch {
      // cache set failed, non-critical
    }

    return { suggestions, node: nodeName, cacheHit: false }
  }

  async invalidatePrefixes(prefixes: string[]): Promise<void> {
    for (const prefix of prefixes) {
      const ringInfo = this.hashRing.getNodeForKey(prefix)
      if (ringInfo.node) {
        await this.redisClient.del(ringInfo.node.name, prefix)
      }
    }
  }

  getHashRingInfo(): ConsistentHashRing {
    return this.hashRing
  }

  getRedisClient(): RedisClient {
    return this.redisClient
  }
}
