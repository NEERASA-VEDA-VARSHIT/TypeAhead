import Fastify from 'fastify'
import cors from '@fastify/cors'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { config } from './config.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const PROJECT_ROOT = path.resolve(__dirname, '..', '..')
import { Trie } from './trie/trie.js'
import { getDb, upsertQuery, closeDb } from './db/sqlite.js'
import { CacheService } from './cache/cacheService.js'
import { SearchBuffer } from './batch/searchBuffer.js'
import { RankingService } from './ranking/rankingService.js'
import { MetricsService } from './metrics/metricsService.js'
import { suggestRoute } from './routes/suggest.js'
import { searchRoute } from './routes/search.js'
import { trendingRoute } from './routes/trending.js'
import { cacheDebugRoute } from './routes/cacheDebug.js'
import { metricsRoute } from './routes/metrics.js'

async function loadDataset(trie: Trie): Promise<void> {
  const csvPath = path.join(PROJECT_ROOT, 'data', 'queries.csv')

  if (!fs.existsSync(csvPath)) {
    console.warn('Dataset not found at ' + csvPath + '. Starting with empty trie.')
    return
  }

  const csvContent = fs.readFileSync(csvPath, 'utf-8')
  const lines = csvContent.trim().split('\n')

  console.log('Loading ' + (lines.length - 1) + ' dataset entries...')

  let count = 0
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim()
    if (!line) continue

    const commaIndex = line.lastIndexOf(',')
    if (commaIndex === -1) continue

    const query = line.substring(0, commaIndex)
    const countVal = parseInt(line.substring(commaIndex + 1), 10)

    if (isNaN(countVal)) continue

    trie.insertQuery(query, countVal, 0)
    upsertQuery(query, countVal, 0)
    count++

    if (count % 10000 === 0) {
      console.log('  Loaded ' + count + ' queries...')
    }
  }

  console.log('Dataset loaded: ' + count + ' queries into Trie and SQLite')
}

async function main(): Promise<void> {
  getDb()

  const trie = new Trie()

  await loadDataset(trie)

  const metrics = new MetricsService()

  const cacheService = new CacheService(trie, config.redis.nodes)

  const searchBuffer = new SearchBuffer(
    trie,
    cacheService,
    metrics,
    config.batch.flushIntervalMs,
    config.batch.maxBufferSize,
  )
  searchBuffer.start()

  const rankingService = new RankingService(trie)
  rankingService.startDecay()

  const app = Fastify({ logger: true })

  await app.register(cors, {
    origin: ['http://localhost:5173', 'http://localhost:3000'],
  })

  suggestRoute(app, cacheService, metrics)
  searchRoute(app, searchBuffer, metrics)
  trendingRoute(app, rankingService, trie)
  cacheDebugRoute(app, cacheService)
  metricsRoute(app, metrics)

  const port = config.server.port

  try {
    await app.listen({ port, host: '0.0.0.0' })
    console.log('Server running on http://localhost:' + port)
  } catch (err) {
    app.log.error(err)
    process.exit(1)
  }

  const shutdown = async () => {
    console.log('Shutting down...')
    searchBuffer.flush()
    searchBuffer.stop()
    rankingService.stopDecay()
    await cacheService.getRedisClient().disconnectAll()
    closeDb()
    await app.close()
    process.exit(0)
  }

  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
}

main()
