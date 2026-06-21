import fs from 'fs'
import path from 'path'

const csvPath = path.join(process.cwd(), 'data', 'queries.csv')

const baseTerms = [
  'iphone', 'samsung', 'google', 'apple', 'macbook', 'ipad', 'airpods',
  'charger', 'cable', 'case', 'screen protector', 'headphones', 'speaker',
  'laptop', 'desktop', 'monitor', 'keyboard', 'mouse', 'webcam', 'router',
  'java', 'python', 'javascript', 'typescript', 'react', 'angular', 'vue',
  'node', 'deno', 'rust', 'go', 'ruby', 'php', 'swift', 'kotlin',
  'tutorial', 'course', 'book', 'guide', 'documentation', 'api',
  'coffee', 'tea', 'water bottle', 'notebook', 'pen', 'backpack',
  'shirt', 'shoes', 'jacket', 'hat', 'sunglasses', 'watch',
  'fitness', 'yoga', 'gym', 'running', 'cycling', 'swimming',
  'camera', 'lens', 'tripod', 'lighting', 'microphone',
  'gaming', 'console', 'controller', 'headset', 'chair', 'desk',
  'tablet', 'smartwatch', 'earbuds', 'power bank', 'stand', 'mount',
  'printer', 'scanner', 'projector', 'whiteboard', 'calendar',
  'algebra', 'calculus', 'statistics', 'probability', 'geometry',
  'physics', 'chemistry', 'biology', 'history', 'geography',
  'english', 'spanish', 'french', 'german', 'chinese', 'japanese',
  'windows', 'linux', 'ubuntu', 'fedora', 'android', 'ios',
  'aws', 'azure', 'gcp', 'docker', 'kubernetes', 'terraform',
  'sql', 'mongodb', 'postgres', 'graphql', 'rest', 'grpc',
  'machine learning', 'deep learning', 'data science', 'ai',
  'blockchain', 'cryptocurrency', 'bitcoin', 'ethereum',
  'design', 'figma', 'sketch', 'photoshop', 'illustrator',
  'marketing', 'seo', 'analytics', 'social media', 'email',
  'photography', 'videography', 'editing', 'animation', '3d',
  'furniture', 'table', 'lamp', 'shelf', 'cabinet', 'drawer',
  'car', 'bike', 'scooter', 'tires', 'battery', 'engine',
  'food', 'pizza', 'burger', 'salad', 'pasta', 'sushi',
  'music', 'guitar', 'piano', 'drums', 'violin', 'flute',
  'sports', 'football', 'basketball', 'tennis', 'golf', 'baseball',
]

const modifiers = [
  'pro', 'max', 'ultra', 'mini', 'lite', 'premium',
  'best', 'top', 'cheap', 'affordable', 'wireless', 'bluetooth',
  'usb-c', 'lightning', 'hdmi', 'vga', 'adapter',
  'for beginners', 'advanced', 'intermediate', 'masterclass',
  'review', 'comparison', 'vs', '2024', '2025', 'near me',
  'online', 'free', 'paid', 'certification', 'bootcamp',
]

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min
}

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)]
}

function generateQuery(): string {
  const term = pickRandom(baseTerms)
  if (Math.random() < 0.25) {
    return term
  }
  const modifier = pickRandom(modifiers)
  if (Math.random() < 0.35) {
    return term + ' ' + modifier
  }
  const term2 = pickRandom(baseTerms)
  if (Math.random() < 0.5) {
    return term + ' ' + modifier + ' ' + term2
  }
  const modifier2 = pickRandom(modifiers)
  const term3 = pickRandom(baseTerms)
  const parts = [term, modifier, term2, modifier2, term3]
  return parts.slice(0, 3 + Math.floor(Math.random() * 3)).join(' ')
}

function generateDataset(rowCount: number): Map<string, number> {
  const counts = new Map<string, number>()

  for (let i = 0; i < rowCount; i++) {
    const query = generateQuery()
    const current = counts.get(query) ?? 0
    const increment = randomInt(1, 1000)
    counts.set(query, current + increment)
  }

  return counts
}

function writeCSV(): void {
  const rowCount = 800000
  const data = generateDataset(rowCount)

  let csv = 'query,count\n'
  for (const [query, count] of data) {
    csv += query + ',' + count + '\n'
  }

  fs.writeFileSync(csvPath, csv)
  console.log('Generated ' + data.size + ' unique queries into ' + csvPath)
}

writeCSV()
