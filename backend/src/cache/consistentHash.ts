import crypto from 'crypto'

export interface RedisNodeInfo {
  host: string
  port: number
  name: string
}

interface VirtualNode {
  hash: bigint
  nodeIndex: number
}

export class ConsistentHashRing {
  private virtualNodes: VirtualNode[] = []
  private nodes: RedisNodeInfo[] = []
  private readonly virtualCount: number

  constructor(virtualCount: number = 100) {
    this.virtualCount = virtualCount
  }

  addNode(node: RedisNodeInfo): void {
    const index = this.nodes.length
    this.nodes.push(node)

    for (let i = 0; i < this.virtualCount; i++) {
      const vnodeKey = node.name + ':' + i
      const hash = this.hashKey(vnodeKey)
      this.virtualNodes.push({ hash, nodeIndex: index })
    }

    this.virtualNodes.sort((a, b) => {
      if (a.hash < b.hash) return -1
      if (a.hash > b.hash) return 1
      return 0
    })
  }

  removeNode(name: string): void {
    const index = this.nodes.findIndex(n => n.name === name)
    if (index === -1) return
    this.nodes.splice(index, 1)
    this.virtualNodes = this.virtualNodes.filter(vn => vn.nodeIndex !== index)

    const nodeIndexMap = new Map<number, number>()
    this.nodes.forEach((_, i) => nodeIndexMap.set(i, i))

    this.virtualNodes = this.virtualNodes.filter(vn => {
      if (vn.nodeIndex === index) return false
      const newIndex = vn.nodeIndex > index ? vn.nodeIndex - 1 : vn.nodeIndex
      nodeIndexMap.set(vn.nodeIndex, newIndex)
      return true
    })

    this.virtualNodes.forEach(vn => {
      vn.nodeIndex = nodeIndexMap.get(vn.nodeIndex) ?? vn.nodeIndex
    })
  }

  getNode(key: string): RedisNodeInfo | null {
    if (this.nodes.length === 0) return null
    if (this.virtualNodes.length === 0) return null

    const hash = this.hashKey(key)

    const nodeIndex = this.binarySearch(hash)
    return this.nodes[nodeIndex]
  }

  private hashKey(key: string): bigint {
    const hash = crypto.createHash('sha256').update(key).digest()
    const hex = hash.toString('hex').substring(0, 16)
    return BigInt('0x' + hex)
  }

  private binarySearch(hash: bigint): number {
    let left = 0
    let right = this.virtualNodes.length - 1

    if (hash > this.virtualNodes[right].hash || hash < this.virtualNodes[0].hash) {
      return this.virtualNodes[0].nodeIndex
    }

    while (left <= right) {
      const mid = Math.floor((left + right) / 2)
      if (this.virtualNodes[mid].hash >= hash) {
        right = mid - 1
      } else {
        left = mid + 1
      }
    }

    return this.virtualNodes[left % this.virtualNodes.length].nodeIndex
  }

  getNodes(): RedisNodeInfo[] {
    return [...this.nodes]
  }

  getNodeForKey(key: string): { node: RedisNodeInfo | null; hashRingSize: number; totalVirtualNodes: number } {
    const node = this.getNode(key)
    return {
      node,
      hashRingSize: this.nodes.length,
      totalVirtualNodes: this.virtualNodes.length,
    }
  }
}
