export const config = {
  redis: {
    nodes: [
      { host: 'localhost', port: 6379, name: 'redis-a' },
      { host: 'localhost', port: 6380, name: 'redis-b' },
      { host: 'localhost', port: 6381, name: 'redis-c' },
    ],
    virtualNodesPerNode: 100,
    ttl: 300,
  },
  ranking: {
    mode: 'trending' as 'historical' | 'trending',
    trendingMultiplier: 5,
    decayRate: 0.95,
    decayIntervalMs: 60000,
  },
  batch: {
    flushIntervalMs: 10000,
    maxBufferSize: 1000,
  },
  server: {
    port: 3001,
  },
  dataset: {
    path: './data/queries.csv',
  },
}
