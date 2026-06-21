import Database from 'better-sqlite3'
import path from 'path'
import { QueryRecord } from '../trie/types.js'

import { fileURLToPath } from 'url'
import { dirname } from 'path'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)
const PROJECT_ROOT = path.resolve(__dirname, '..', '..', '..')
const DB_PATH = path.join(PROJECT_ROOT, 'data', 'typeahead.db')

let db: Database.Database

export function getDb(): Database.Database {
  if (!db) {
    db = new Database(DB_PATH)
    db.pragma('journal_mode = WAL')
    db.pragma('synchronous = NORMAL')
    initSchema()
  }
  return db
}

function initSchema(): void {
  const database = getDb()
  database.exec(`
    CREATE TABLE IF NOT EXISTS queries (
      query TEXT PRIMARY KEY,
      total_count INTEGER DEFAULT 0,
      recent_count INTEGER DEFAULT 0
    )
  `)
}

export function upsertQuery(query: string, totalCount: number, recentCount: number): void {
  const database = getDb()
  const stmt = database.prepare(`
    INSERT INTO queries (query, total_count, recent_count)
    VALUES (?, ?, ?)
    ON CONFLICT(query) DO UPDATE SET
      total_count = excluded.total_count,
      recent_count = excluded.recent_count
  `)
  stmt.run(query, totalCount, recentCount)
}

export function batchUpsertQueries(records: QueryRecord[]): number {
  const database = getDb()
  const stmt = database.prepare(`
    INSERT INTO queries (query, total_count, recent_count)
    VALUES (?, ?, ?)
    ON CONFLICT(query) DO UPDATE SET
      total_count = total_count + excluded.total_count,
      recent_count = recent_count + excluded.recent_count
  `)

  const insertMany = database.transaction((items: QueryRecord[]) => {
    let count = 0
    for (const item of items) {
      stmt.run(item.query, item.totalCount, item.recentCount)
      count++
    }
    return count
  })

  return insertMany(records)
}

export function loadAllQueries(): QueryRecord[] {
  const database = getDb()
  const rows = database.prepare('SELECT query, total_count, recent_count FROM queries').all() as any[]
  return rows.map(r => ({
    query: r.query,
    totalCount: r.total_count,
    recentCount: r.recent_count,
  }))
}

export function getTrendingQueries(limit = 10): QueryRecord[] {
  const database = getDb()
  const rows = database.prepare(`
    SELECT query, total_count, recent_count,
           (total_count + recent_count * 5) as score
    FROM queries
    ORDER BY score DESC
    LIMIT ?
  `).all(limit) as any[]
  return rows.map(r => ({
    query: r.query,
    totalCount: r.total_count,
    recentCount: r.recent_count,
  }))
}

export function closeDb(): void {
  if (db) {
    db.close()
  }
}
