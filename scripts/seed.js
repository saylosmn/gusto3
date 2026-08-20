/*
 * Standalone seed script — populates a fully working three-branch site.
 * Usage:  node scripts/seed.js
 * Reads MONGO_URL and DB_NAME from the environment or /app/.env
 */
const { MongoClient } = require('mongodb')
const fs = require('fs')
const path = require('path')

function loadEnv() {
  const envPath = path.join(__dirname, '..', '.env')
  if (!fs.existsSync(envPath)) return
  const content = fs.readFileSync(envPath, 'utf8')
  content.split('\n').forEach((line) => {
    const m = line.match(/^\s*([\w.]+)\s*=\s*(.*)\s*$/)
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '')
  })
}
loadEnv()

const seed = require('../lib/seed-data.json')

const SEED_MAP = {
  settings: 'settings',
  branches: 'branches',
  opening_hours: 'openingHours',
  categories: 'categories',
  menu_items: 'menuItems',
  testimonials: 'testimonials',
  gallery_images: 'gallery',
}

async function run() {
  const url = process.env.MONGO_URL
  const dbName = process.env.DB_NAME
  if (!url) throw new Error('MONGO_URL is not set')
  const client = new MongoClient(url)
  await client.connect()
  const db = client.db(dbName)
  for (const [coll, key] of Object.entries(SEED_MAP)) {
    await db.collection(coll).deleteMany({})
    const rows = seed[key] || []
    if (rows.length) await db.collection(coll).insertMany(rows.map((r) => ({ ...r })))
    console.log(`  seeded ${coll}: ${rows.length}`)
  }
  await client.close()
  console.log('Seed complete.')
}

run().catch((e) => { console.error(e); process.exit(1) })
