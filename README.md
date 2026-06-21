# Search Typeahead System

A distributed search typeahead/autocomplete system implemented for a university assignment. Uses a Trie data structure with augmented nodes, Redis caching with consistent hashing, and batch write processing.

---

## Table of Contents

1. [System Architecture](#1-system-architecture)
2. [Trie Architecture](#2-trie-architecture)
3. [Augmented Trie Explanation](#3-augmented-trie-explanation)
4. [Redis Architecture](#4-redis-architecture)
5. [Consistent Hashing Explanation](#5-consistent-hashing-explanation)
6. [Virtual Nodes Explanation](#6-virtual-nodes-explanation)
7. [Cache Flow](#7-cache-flow)
8. [Batch Write Flow](#8-batch-write-flow)
9. [Trending Score Design](#9-trending-score-design)
10. [Tradeoffs](#10-tradeoffs)
11. [Performance Considerations](#11-performance-considerations)
12. [Viva Questions and Answers](#12-viva-questions-and-answers)

---

## 1. System Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                           Frontend (React)                          │
│                          localhost:5173                             │
└──────────────────────────┬──────────────────────────────────────────┘
                           │ HTTP (proxied via Vite)
                           ▼
┌─────────────────────────────────────────────────────────────────────┐
│                         Backend (Fastify)                           │
│                         localhost:3001                              │
│                                                                     │
│  ┌───────────┐  ┌──────────┐  ┌──────────┐  ┌──────────────────┐  │
│  │  Routes   │  │  Search  │  │ Ranking  │  │    Metrics       │  │
│  │  /suggest │──│  Buffer  │  │ Service  │  │    Service       │  │
│  │  /search  │  └────┬─────┘  └──────────┘  └──────────────────┘  │
│  │  /trending│       │                                              │
│  │  /metrics │  ┌────▼─────────────────────────────────────────┐   │
│  │  /cache/  │  │              Cache Service                   │   │
│  │   debug   │  │  ┌────────────────┐  ┌──────────────────┐   │   │
│  └───────────┘  │  │ ConsistentHash │  │   Trie (Aug.)    │   │   │
│                 │  │     Ring       │  │   in-memory      │   │   │
│                 │  └───────┬────────┘  └────────┬─────────┘   │   │
│                 └──────────┼────────────────────┼──────────────┘   │
│                            │                    │                  │
│                    ┌───────▼──────┐    ┌────────▼─────────┐       │
│                    │  Redis       │    │    SQLite         │       │
│                    │  3 nodes     │    │  (better-sqlite3) │       │
│                    └──────────────┘    └──────────────────┘       │
└─────────────────────────────────────────────────────────────────────┘
```

### Data Flow

```
User types "iph"
  │
  ▼
Frontend debounces (300ms)
  │
  ▼
GET /suggest?q=iph
  │
  ▼
Cache Service
  │
  ├─▶ Consistent Hash Ring ──▶ SHA256("iph") ──▶ redis-b
  │                               │
  │                          Check cache
  │                               │
  │                    ┌──────────┴──────────┐
  │                    ▼                     ▼
  │               Cache HIT             Cache MISS
  │                    │                     │
  │              Return cached          Query Trie
  │              suggestions            (O(prefix length))
  │                                         │
  │                                    Cache result
  │                                    (TTL: 300s)
  │                                         │
  │                                    Return suggestions
  │
  ▼
Frontend renders dropdown with suggestions, counts, and scores
```

---

## 2. Trie Architecture

```
                    ROOT
                     │
             ┌───────┼────────┬───────┐
             i      p        j      c
             │       │        │      │
             p       h        a     o
             │       │        │      │
             h       o        v     f
             │       │        │      │
             o       n        a     f
             │       │        │      │
             n       e        │     e
             │       │        │      │
             e       │        │     e
                     │        │
              isTerminal: true  isTerminal: true
              topSuggestions:   topSuggestions:
              [iphone: 100000,  [java: 90000,
               iphone 15: 85000, javascript: 75000,
               iphone charger:   java tutorial: 50000]
               60000]
```

Each node stores:
- `children`: Map of character → TrieNode
- `isTerminal`: marks end of a complete query
- `topSuggestions`: Top-10 suggestions at this prefix (pre-computed)

---

## 3. Augmented Trie Explanation

### Standard Trie Problem

In a standard Trie, to get suggestions for a prefix, you must:
1. Navigate to the prefix node
2. Traverse the entire subtree to collect all terminal nodes
3. Sort by score
4. Return top-K

This is O(prefix_length + subtree_size) — unacceptable for large datasets.

### Augmented Solution

Each node pre-computes and stores its top-10 suggestions:

```typescript
interface TrieNode {
  children: Map<string, TrieNode>
  isTerminal: boolean
  topSuggestions: Suggestion[]  // pre-computed top 10
}
```

During insertion, when we add a query, we update `topSuggestions` on every node along the path. We insert the new suggestion and keep only the top 10 by score.

### Lookup Cost

```
O(prefix_length)
```

No subtree traversal needed. The top-10 are immediately available at the prefix node.

### Insertion Cost

```
O(prefix_length * log(10)) = O(prefix_length)
```

Since we only maintain top-10 (constant size), sorting is O(10 log 10) = O(1).

---

## 4. Redis Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                         Consistent Hash Ring                        │
│                                                                     │
│                          ◄── Ring ──►                               │
│                                                                     │
│    ┌─────────┐          ┌─────────┐          ┌─────────┐          │
│    │ redis-a │          │ redis-b │          │ redis-c │          │
│    │ :6379   │          │ :6380   │          │ :6381   │          │
│    │ 100 VN  │          │ 100 VN  │          │ 100 VN  │          │
│    └────┬────┘          └────┬────┘          └────┬────┘          │
│         │                    │                    │                │
│         ▼                    ▼                    ▼                │
│    ┌─────────┐          ┌─────────┐          ┌─────────┐         │
│    │  Redis  │          │  Redis  │          │  Redis  │         │
│    │ Server  │          │  Server │          │  Server │         │
│    └─────────┘          └─────────┘          └─────────┘         │
└─────────────────────────────────────────────────────────────────────┘
```

Three independent Redis instances (NOT Redis Cluster). Each acts as a standalone cache. Keys are distributed using consistent hashing.

### Cache Key Format

```
Key: <prefix>          (e.g., "iph")
Value: JSON string of top-10 suggestions
TTL: 300 seconds
```

---

## 5. Consistent Hashing Explanation

### Problem

With N Redis nodes and simple modulo hashing (`hash(key) % N`):
- Adding/removing a node causes almost all keys to remap
- Cache miss storm on node changes

### Solution: Consistent Hashing

1. Create a hash ring (logical circle of hash values)
2. Each node is placed on the ring at multiple points (virtual nodes)
3. For a key, hash it and walk clockwise to find the nearest node
4. When a node is added/removed, only keys mapping to that node's range are affected

```
                    Hash Ring (SHA-256)
                        
               [0] ◄──────────► [2^64-1]
                    │         │
                    │    ▲    │
                    │    │    │
              ┌─────┴────┴────┴─────┐
              │  Key "iph" hashes   │
              │  to position X      │
              │  Walk clockwise →   │
              │  Nearest node:      │
              │  redis-b            │
              └─────────────────────┘
```

### Our Implementation

```typescript
class ConsistentHashRing {
  addNode(node)    // places 100 virtual nodes on ring
  removeNode(name) // removes node and its virtual nodes
  getNode(key)     // SHA256(key) → binary search on ring
}
```

- Hash function: SHA-256 (first 64 bits as BigInt)
- Virtual nodes: 100 per physical node
- Lookup: binary search on sorted virtual node array

---

## 6. Virtual Nodes Explanation

### Why Virtual Nodes?

Without virtual nodes, a physical node maps to a single point on the ring. This causes:

1. **Uneven distribution**: nodes may get very different ranges
2. **Hotspotting**: popular keys may cluster on one node

### Solution

Each physical node creates multiple virtual replicas on the ring:

```
Physical Node: redis-a
Virtual Nodes: redis-a:0, redis-a:1, ..., redis-a:99
                   │         │                │
                   ▼         ▼                ▼
               [point_0] [point_1] ...  [point_99]
               
Each virtual node is independently placed on the ring via SHA-256 hash.
```

With 100 virtual nodes per physical node:
- 3 physical nodes × 100 = 300 points on the ring
- Keys distribute more evenly
- Adding/removing a node shifts only ~1/N of keys (where N is the share of virtual nodes)

### Tuning

- More virtual nodes → better distribution → more memory for the ring
- 100 is a good balance for 3 Redis nodes
- Formula: `virtual_nodes = 100 * number_of_physical_nodes`

---

## 7. Cache Flow

```
GET /suggest?q=<prefix>
       │
       ▼
┌─────────────────────────────────────┐
│  1. Compute hash of prefix          │
│  2. Find Redis node via consistent  │
│     hash ring                       │
│  3. Check Redis cache               │
│                                     │
│  ┌──────────┐    ┌───────────┐     │
│  │Cache HIT │    │Cache MISS │     │
│  └────┬─────┘    └─────┬─────┘     │
│       │                │           │
│  Return cached    Query Trie       │
│  suggestions      (O(|prefix|))    │
│       │                │           │
│       │           Store in Redis   │
│       │           with TTL=300s    │
│       │                │           │
│       └────────┬───────┘           │
│                ▼                   │
│         Return JSON                │
│         {                          │
│           suggestions: [...],      │
│           cacheHit: true/false,    │
│           cacheNode: "redis-b"     │
│         }                          │
└─────────────────────────────────────┘
```

### Cache Invalidation

When batch flush updates query counts:

1. Generate all prefixes of changed queries
2. For each prefix, find the responsible Redis node via consistent hashing
3. Delete only that specific key from that specific Redis node
4. Next request for that prefix will be a cache miss and re-populate

This avoids flushing entire Redis nodes unnecessarily.

---

## 8. Batch Write Flow

### Problem

Every user search must not immediately hit the database. With high traffic:
- Database connection pool exhaustion
- Trie lock contention
- Unnecessary write amplification

### Solution: SearchBuffer

```
User searches "iphone"
       │
       ▼
POST /search { query: "iphone" }
       │
       ▼
SearchBuffer.addSearch("iphone")
       │
       ▼
Buffer: { "iphone": 25, "java tutorial": 10, ... }
(Only in-memory Map)
       │
       ▼
Background worker:
  ┌──────────┐    ┌──────────────┐
  │Timer: 10s│    │Buffer size   │
  │elapsed   │    │>= 1000       │
  └─────┬────┘    └──────┬───────┘
        │                │
        └────────┬───────┘
                 ▼
          FLUSH triggered
                 │
                 ▼
    1. Aggregate duplicates
       ┌──────────────────┐
       │ "iphone": 25     │
       │ "java": 10       │
       └──────────────────┘
                 │
                 ▼
    2. UPDATE SQLite
       (batch transaction)
                 │
                 ▼
    3. UPDATE Trie counts
       (updateSuggestionCounts)
                 │
                 ▼
    4. Generate prefixes
       "iphone" → i, ip, iph, ipho, iphon, iphone
                 │
                 ▼
    5. Invalidate affected cache keys
       (per Redis node via consistent hash)
                 │
                 ▼
    6. Log: "24 queries flushed, saved 376 DB writes"
```

### Write Reduction

Without batching: 1000 searches = 1000 database writes.

With batching:
- 1000 searches → buffer → flush → ~100-200 aggregated DB writes
- Write reduction: 80-90%

---

## 9. Trending Score Design

### Scoring Formula

```typescript
score = totalCount + recentCount * 5
```

- `totalCount`: all-time count of this search
- `recentCount`: count from recent period (decays over time)
- Multiplier `5`: gives recent activity 5× weight over historical

### Decay Mechanism

```typescript
every 60 seconds:
  recentCount *= 0.95   // exponential decay
```

After 1 minute: 95% of recentCount remains
After 5 minutes: ~77% remains
After 10 minutes: ~60% remains
After 30 minutes: ~21% remains

This ensures:
- Trending queries rise quickly
- Old trends fade naturally
- Popular queries stay visible longer

### Switching Modes

```typescript
// config.ts
ranking: {
  mode: 'trending' | 'historical'
}
```

- **Historical**: `score = totalCount` (stable, predictable)
- **Trending**: `score = totalCount + recentCount * 5` (responsive to bursts)

---

## 10. Tradeoffs

| Decision | Benefit | Cost |
|----------|---------|------|
| **Augmented Trie** | O(prefix) lookup, no subtree traversal | O(prefix) insertion cost, memory overhead for storing top-10 at each node |
| **Top-10 per node** | Instant suggestions | May miss relevant results that are not in global top-10 for deeper prefixes |
| **Consistent Hashing** | Minimal cache reshuffling on node changes | More complex than modulo, requires virtual node management |
| **3 Redis nodes (not cluster)** | Simple setup, no cluster management | Manual data distribution, no automatic failover |
| **Batch writes** | 80-90% reduction in DB writes | Data is eventually consistent (up to 10s delay) |
| **Trending score** | Catches trending queries quickly | Recent spikes can temporarily dominate |
| **SHA-256 for hashing** | Cryptographically uniform distribution | Overkill for this use case; murmur3 would be faster |
| **SQLite** | Simple, zero-config, ACID compliant | Not suitable for horizontal scaling |

---

## 11. Performance Considerations

### Trie Memory

Each node stores:
- `Map` object overhead: ~80 bytes
- Character key: ~2 bytes
- `topSuggestions` array (10 items): ~400 bytes

For 100K queries with average length 15:
- ~1.5M nodes × ~500 bytes ≈ 750 MB (worst case)
- In practice, shared prefixes make it much less
- Estimated: 100-200 MB for 100K queries

### Optimizations

1. **WAL mode**: SQLite Write-Ahead Logging for concurrent reads
2. **Batch transactions**: Single SQLite transaction per flush
3. **Cache TTL**: 300 seconds balances freshness with hit rate
4. **Debounce**: 300ms on frontend prevents unnecessary API calls
5. **Pre-computed top-10**: No runtime sorting at query time

### Bottleneck Analysis

| Component | Bottleneck | Mitigation |
|-----------|------------|------------|
| Trie insertion | CPU-bound for large datasets | Batch loading at startup only |
| Trie lookup | Memory-bound (cache misses) | Hot paths cached in L1/L2 |
| Redis | Network I/O | Keep Redis on same network/VLAN |
| SQLite | Write lock contention | WAL mode, batch writes |
| Network | Latency to Redis | Connection pooling (ioredis handles this) |

---

## 12. Viva Questions and Answers

### Q1: Why Trie instead of a database LIKE query?

**A**: Database `LIKE 'prefix%'` requires a full table scan or index scan. Even with an index, it's O(log n) for lookup + O(k) for collecting results. Trie gives O(prefix_length) guaranteed — no dependence on dataset size. For a typeahead system handling millions of queries, the Trie is the optimal data structure.

### Q2: Why augmented Trie? What's wrong with a standard Trie?

**A**: A standard Trie requires traversing the entire subtree under a prefix to collect all suggestions, then sorting them. This is O(subtree_size) which can be thousands of nodes. The augmented version stores pre-computed top-10 at each node, making suggestion retrieval O(prefix_length) — just traverse to the node and return its stored list. No subtree traversal needed.

### Q3: Why consistent hashing instead of simple modulo?

**A**: With modulo (`hash(key) % N`), adding or removing a Redis node causes (N-1)/N of all keys to remap to different nodes. With 3 nodes, that's ~67% cache miss rate on any topology change. Consistent hashing limits reshuffling to only K/N keys (where K is the number of virtual nodes for the affected node). With 100 VNs per node, only ~0.3% of keys need remapping.

### Q4: Why 3 independent Redis instances instead of Redis Cluster?

**A**: Redis Cluster requires at least 3 master nodes and introduces cluster management complexity (gossip protocol, slot migration). For a teaching project, independent instances with consistent hashing demonstrate the same concept more transparently. The consistent hash ring is implemented manually, which is the educational goal.

### Q5: Why batch writes? Why not update immediately?

**A**: Immediate writes to SQLite on every search would create a write bottleneck. With 1000 QPS, each search generates a write to SQLite + Trie update + possible cache invalidation. Batch writes aggregate these into periodic flushes (every 10s or 1000 items), reducing database writes by 80-90% and smoothing out write spikes. The tradeoff is eventual consistency — a search may take up to 10s to affect suggestions.

### Q6: How does trending work?

**A**: We maintain `recentCount` alongside `totalCount`. Each search increments both, but `recentCount` decays exponentially (×0.95 every minute). The trending score is `totalCount + recentCount * 5`. This means:
- A query with 100K total and 1000 recent: score = 105,000
- A query with 10K total and 5000 recent: score = 35,000

The 5× multiplier on recentCount makes trending queries surface quickly even if their historical count is low.

### Q7: How does cache invalidation work?

**A**: When a query's counts are updated (e.g., "iphone charger" gets +1), we:
1. Generate all prefixes: "i", "ip", "iph", ..., "iphone charger"
2. For each prefix, find the correct Redis node via consistent hashing
3. Delete only that specific key

This is surgical — we don't flush entire nodes or even clear all cache entries for a query. Only the 15 affected keys across Redis nodes are deleted.

### Q8: Why top-10 at every node? Why not compute on the fly?

**A**: Computing top-K on the fly requires:
1. Traversing the subtree (potentially thousands of nodes)
2. Collecting all terminal suggestions
3. Sorting by score
4. Taking top-10

This is O(dataset_size) per request. With pre-computed top-10 at each node, lookup is O(prefix_length). The memory cost is justified by the query-time performance gain.

### Q9: What happens when Redis goes down?

**A**: The system degrades gracefully. The Cache Service catches Redis errors silently. On cache miss (or Redis failure), it falls back to the Trie directly. Suggestions still work — just without the caching benefit. The consistent hash ring still identifies which node would have been responsible, but the get/set operations simply return null.

### Q10: How would you scale this system?

**A**: 
- **More Redis nodes**: Add to the config, add to Docker Compose, call `hashRing.addNode()` and `redisClient.addNode()` — only ~0.3% of cache keys would miss
- **Read replicas**: Scale frontend horizontally behind a load balancer
- **Trie sharding**: Split the Trie by prefix range across multiple backend instances
- **Database**: Replace SQLite with PostgreSQL for concurrent writes
- **Write buffer**: Use Redis List or Kafka for the write buffer instead of in-memory Map

---

## API Reference

### GET /suggest?q=<prefix>

Returns top-10 suggestions for the given prefix.

```json
{
  "prefix": "iph",
  "suggestions": [
    { "query": "iphone", "totalCount": 100000, "recentCount": 5000, "score": 125000 },
    { "query": "iphone 15", "totalCount": 85000, "recentCount": 3000, "score": 100000 }
  ],
  "cacheHit": true,
  "cacheNode": "redis-b"
}
```

### POST /search

Submit a search query. Updates buffer (not immediate DB write).

```json
// Request
{ "query": "iphone charger" }

// Response
{ "message": "Searched" }
```

### GET /trending

Returns top-10 trending queries ranked by score.

```json
{
  "trending": [
    { "query": "iphone", "totalCount": 100000, "recentCount": 5000, "score": 125000 },
    ...
  ]
}
```

### GET /cache/debug?prefix=<prefix>

Debug endpoint showing consistent hashing behavior.

```json
{
  "prefix": "iph",
  "node": "redis-b",
  "cacheHit": true,
  "suggestions": [...],
  "hashRing": {
    "nodes": ["redis-a", "redis-b", "redis-c"],
    "virtualNodesPerNode": 100,
    "totalNodes": 3
  }
}
```

### GET /metrics

System metrics.

```json
{
  "totalSearches": 1500,
  "suggestRequests": 8500,
  "cacheHits": 7200,
  "cacheMisses": 1300,
  "cacheHitRate": "84.71%",
  "batchFlushes": 45,
  "databaseWrites": 320,
  "queriesFlushed": 1500
}
```

---

## Running the Project

### Prerequisites

- Node.js 18+
- Docker Desktop (for Redis)
- npm

### Setup

```bash
# 1. Start Redis instances
docker compose up -d

# 2. Install backend dependencies
cd backend
npm install

# 3. Generate dataset (100K+ rows)
npm run generate-data

# 4. Start backend
npm run dev

# 5. Install frontend dependencies (new terminal)
cd frontend
npm install

# 6. Start frontend
npm run dev
```

Frontend: http://localhost:5173
Backend: http://localhost:3001

---

## Project Structure

```
TypeAhead/
├── docker-compose.yml          # 3 Redis instances
├── README.md                   # This file
├── data/
│   └── queries.csv             # Dataset (361K unique queries)
├── backend/
│   ├── package.json
│   ├── tsconfig.json
│   └── src/
│       ├── index.ts            # Entry point: wiring everything together
│       ├── config.ts           # Configuration constants
│       ├── generateData.ts     # Dataset generator
│       ├── trie/
│       │   ├── types.ts        # TrieNode, Suggestion interfaces
│       │   └── trie.ts         # Trie implementation (augmented)
│       ├── cache/
│       │   ├── consistentHash.ts  # Consistent hash ring
│       │   ├── redisClient.ts     # Redis connection manager
│       │   └── cacheService.ts    # Caching orchestration
│       ├── batch/
│       │   └── searchBuffer.ts    # Batch write buffer
│       ├── ranking/
│       │   └── rankingService.ts  # Trending & decay logic
│       ├── metrics/
│       │   └── metricsService.ts  # Metrics tracking
│       ├── routes/
│       │   ├── suggest.ts       # GET /suggest
│       │   ├── search.ts        # POST /search
│       │   ├── trending.ts      # GET /trending
│       │   ├── cacheDebug.ts    # GET /cache/debug
│       │   └── metrics.ts       # GET /metrics
│       └── db/
│           └── sqlite.ts        # SQLite persistence
└── frontend/
    ├── package.json
    ├── tsconfig.json
    ├── vite.config.ts
    ├── tailwind.config.js
    ├── postcss.config.js
    ├── index.html
    └── src/
        ├── main.tsx
        ├── App.tsx
        ├── index.css
        ├── api/
        │   └── api.ts           # API client
        ├── hooks/
        │   ├── useDebounce.ts   # Debounce hook
        │   └── useTypeahead.ts  # Typeahead logic hook
        └── components/
            ├── SearchInput.tsx   # Search input with loading
            ├── Suggestions.tsx   # Suggestion dropdown
            └── Trending.tsx      # Trending section
```

---

## TypeScript Interfaces

```typescript
// Trie
interface TrieNode {
  children: Map<string, TrieNode>
  isTerminal: boolean
  topSuggestions: Suggestion[]
}

interface Suggestion {
  query: string
  totalCount: number
  recentCount: number
  score: number
}

interface QueryRecord {
  query: string
  totalCount: number
  recentCount: number
}

// Cache
interface RedisNodeInfo {
  host: string
  port: number
  name: string
}

// Consistent Hashing
class ConsistentHashRing {
  addNode(node: RedisNodeInfo): void
  removeNode(name: string): void
  getNode(key: string): RedisNodeInfo | null
}

// Metrics
interface Metrics {
  totalSearches: number
  suggestRequests: number
  cacheHits: number
  cacheMisses: number
  cacheHitRate: string
  batchFlushes: number
  databaseWrites: number
  queriesFlushed: number
}
```
