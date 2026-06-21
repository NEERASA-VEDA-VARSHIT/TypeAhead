import Redis from 'ioredis'
import { RedisNodeInfo } from './consistentHash.js'

export class RedisClient {
  private clients: Map<string, Redis> = new Map()

  addNode(node: RedisNodeInfo): void {
    if (this.clients.has(node.name)) return
    const client = new Redis({
      host: node.host,
      port: node.port,
      retryStrategy: (times: number) => Math.min(times * 50, 2000),
      maxRetriesPerRequest: 3,
    })
    client.on('error', (err: Error) => {
      console.error('Redis error on ' + node.name + ':', err.message)
    })
    this.clients.set(node.name, client)
  }

  getClient(name: string): Redis | null {
    return this.clients.get(name) ?? null
  }

  async get(nodeName: string, key: string): Promise<string | null> {
    const client = this.clients.get(nodeName)
    if (!client) return null
    try {
      return await client.get(key)
    } catch {
      return null
    }
  }

  async set(nodeName: string, key: string, value: string, ttl: number): Promise<void> {
    const client = this.clients.get(nodeName)
    if (!client) return
    try {
      await client.setex(key, ttl, value)
    } catch {
      // silently fail
    }
  }

  async del(nodeName: string, key: string): Promise<void> {
    const client = this.clients.get(nodeName)
    if (!client) return
    try {
      await client.del(key)
    } catch {
      // silently fail
    }
  }

  async flushAll(): Promise<void> {
    for (const [name, client] of this.clients) {
      try {
        await client.flushall()
      } catch {
        console.error('Failed to flush Redis node:', name)
      }
    }
  }

  async disconnectAll(): Promise<void> {
    for (const client of this.clients.values()) {
      await client.quit()
    }
  }
}
