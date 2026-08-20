import { MongoClient } from 'mongodb'
import { v4 as uuidv4 } from 'uuid'
import { NextResponse } from 'next/server'
import seedData from '../../../lib/seed-data.json'

let client
let db

async function connectToMongo() {
  if (!client) {
    client = new MongoClient(process.env.MONGO_URL)
    await client.connect()
    db = client.db(process.env.DB_NAME)
  }
  return db
}

// seed collection name -> key in seed-data.json
const SEED_MAP = {
  settings: 'settings',
  branches: 'branches',
  opening_hours: 'openingHours',
  categories: 'categories',
  menu_items: 'menuItems',
  testimonials: 'testimonials',
  gallery_images: 'gallery',
}

async function seedDatabase(database, { force = false } = {}) {
  const count = await database.collection('branches').countDocuments()
  if (count > 0 && !force) return false
  for (const [coll, key] of Object.entries(SEED_MAP)) {
    await database.collection(coll).deleteMany({})
    const rows = seedData[key] || []
    if (rows.length) await database.collection(coll).insertMany(rows.map((r) => ({ ...r })))
  }
  return true
}

function clean(doc) {
  if (!doc) return doc
  const { _id, ...rest } = doc
  return rest
}

function cors(res) {
  res.headers.set('Access-Control-Allow-Origin', process.env.CORS_ORIGINS || '*')
  res.headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
  res.headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization')
  return res
}

export async function OPTIONS() {
  return cors(new NextResponse(null, { status: 200 }))
}

// --- Ulaanbaatar clock helpers (all reservation logic runs in Asia/Ulaanbaatar) ---
function nowUB() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ulaanbaatar', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(new Date())
  const o = {}
  parts.forEach((x) => { o[x.type] = x.value })
  const hour = o.hour === '24' ? '00' : o.hour
  return { date: `${o.year}-${o.month}-${o.day}`, time: `${hour}:${o.minute}` }
}
function toMin(hhmm) { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m }

// --- Web3Forms: шинэ ширээний захиалгыг Gmail рүү мэдэгдэх ---
// Түлхүүр тавиагүй бол чимээгүй алгасна (захиалга DB-д хэвээр хадгалагдана).
// Web3Forms-ийн өмнө Cloudflare байдаг тул сервер талын хүсэлтийг заримдаа
// challenge-дэж болзошгүй — тэр тохиолдолд клиент browser-аасаа дахин илгээнэ.
const OCCASION_MN = {
  none: '—', birthday: 'Төрсөн өдөр', anniversary: 'Ой', business: 'Ажил хэрэг',
  date: 'Болзоо', celebration: 'Баяр ёслол',
}

function web3formsKey() {
  return process.env.WEB3FORMS_ACCESS_KEY || process.env.NEXT_PUBLIC_WEB3FORMS_ACCESS_KEY || ''
}

// Мэйлийн талбаруудыг бэлдэнэ (access_key-гүй). Клиент дахин илгээх үед
// ижил формат гарахын тулд энэ нэг л газраас үүснэ.
function buildMailFields(reservation, branch, locale = 'mn') {
  const branchName =
    branch?.translations?.name?.[locale] || branch?.translations?.name?.mn || branch?.slug || reservation.branchId
  const stamp = nowUB()
  return {
    subject: `Шинэ захиалга · ${branchName} · ${reservation.date} ${reservation.time} · ${reservation.partySize} хүн`,
    from_name: 'Gusto вэбсайт',
    botcheck: '',
    // Утасны мэдэгдэлд эхний мөр нь харагддаг тул нэг мөрийн хураангуйг тэргүүнд тавина.
    message: `${branchName} · ${reservation.date} ${reservation.time} · ${reservation.partySize} хүн · ${reservation.name} · ${reservation.phone}`,
    'Салбар': branchName,
    'Огноо': reservation.date,
    'Цаг': reservation.time,
    'Хүний тоо': String(reservation.partySize),
    'Зочны нэр': reservation.name,
    'Утас': reservation.phone,
    'Тохиолдол': OCCASION_MN[reservation.occasion] || reservation.occasion,
    'Тэмдэглэл': reservation.notes || '—',
    'Зочны хэл': reservation.guestLocale,
    'Захиалгын дугаар': reservation.id,
    'Хүлээн авсан (УБ цагаар)': `${stamp.date} ${stamp.time}`,
  }
}

async function notifyWeb3Forms(fields) {
  const accessKey = web3formsKey()
  if (!accessKey) return false
  const res = await fetch('https://api.web3forms.com/submit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ access_key: accessKey, ...fields }),
    // Богино timeout — Cloudflare-т хаагдвал зочныг удаан хүлээлгэхгүй,
    // клиент талын нөөц зам ажиллана.
    signal: AbortSignal.timeout(4000),
  })
  if (!res.ok) throw new Error(`Web3Forms ${res.status}`)
  const data = await res.json().catch(() => ({}))
  if (!data.success) throw new Error(data.message || 'Web3Forms rejected')
  return true
}

async function handleRoute(request, { params }) {
  const { path = [] } = await params
  const route = `/${(path || []).join('/')}`
  const method = request.method

  try {
    const database = await connectToMongo()

    if (route === '/health' && method === 'GET') {
      return cors(NextResponse.json({ ok: true }))
    }

    if (route === '/seed' && method === 'POST') {
      await seedDatabase(database, { force: true })
      return cors(NextResponse.json({ ok: true, seeded: true }))
    }

    if (route === '/bootstrap' && method === 'GET') {
      await seedDatabase(database)
      const [settings, branches, hours, categories, items, testimonials, gallery] = await Promise.all([
        database.collection('settings').find({}).toArray(),
        database.collection('branches').find({ isDeleted: { $ne: true } }).toArray(),
        database.collection('opening_hours').find({}).toArray(),
        database.collection('categories').find({ isActive: { $ne: false } }).toArray(),
        database.collection('menu_items').find({}).toArray(),
        database.collection('testimonials').find({ isVisible: { $ne: false } }).toArray(),
        database.collection('gallery_images').find({}).toArray(),
      ])
      const S = {}
      settings.forEach((s) => { S[s.key] = clean(s) })
      const brand = {
        name: (S['brandName'] && S['brandName'].value) || 'Gusto',
        tagline: (S['tagline'] && S['tagline'].translations) || {},
        positioning: (S['positioning'] && S['positioning'].translations) || {},
        phone: (S['phone'] && S['phone'].value) || '',
        social: {
          instagram: (S['social.instagram'] && S['social.instagram'].value) || '',
          facebook: (S['social.facebook'] && S['social.facebook'].value) || '',
        },
      }
      const branchesOut = branches
        .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
        .map((b) => ({
          ...clean(b),
          openingHours: hours.filter((h) => h.branchId === b.id).map(clean).sort((x, y) => x.weekday - y.weekday),
          testimonials: testimonials.filter((t) => t.branchId === b.id).map(clean),
          gallery: gallery.filter((g) => g.branchId === b.id).map(clean).sort((x, y) => (x.sortOrder || 0) - (y.sortOrder || 0)),
        }))
      return cors(NextResponse.json({
        brand,
        branches: branchesOut,
        categories: categories.map(clean).sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0)),
        menuItems: items.map(clean).sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0)),
      }))
    }

    if (route === '/reservations' && method === 'POST') {
      const body = await request.json().catch(() => ({}))
      const { branchId, name, phone, partySize, date, time } = body
      if (!branchId || !name || !phone || !partySize || !date || !time) {
        return cors(NextResponse.json({ error: 'MISSING_FIELDS' }, { status: 400 }))
      }
      const branch = await database.collection('branches').findOne({ id: branchId, isDeleted: { $ne: true } })
      if (!branch) return cors(NextResponse.json({ error: 'MISSING_FIELDS' }, { status: 400 }))

      // Reject past times (Ulaanbaatar time)
      const now = nowUB()
      if (date < now.date || (date === now.date && time <= now.time)) {
        return cors(NextResponse.json({ error: 'PAST_TIME' }, { status: 400 }))
      }

      // Validate against that branch's opening hours for the requested weekday
      const [y, m, d] = date.split('-').map(Number)
      const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay() // 0 = Sunday
      const dayHours = await database.collection('opening_hours').find({ branchId, weekday }).toArray()
      if (dayHours.length) {
        const h = dayHours[0]
        const t = toMin(time)
        if (h.opensAt && t < toMin(h.opensAt)) return cors(NextResponse.json({ error: 'BEFORE_OPEN' }, { status: 400 }))
        if (h.closesAt && t > toMin(h.closesAt)) return cors(NextResponse.json({ error: 'AFTER_CLOSE' }, { status: 400 }))
      }

      const reservation = {
        id: uuidv4(),
        branchId,
        name: String(name).slice(0, 120),
        phone: String(phone).slice(0, 40),
        partySize: Number(partySize) || 1,
        date, time,
        occasion: body.occasion || 'none',
        notes: String(body.notes || '').slice(0, 500),
        guestLocale: body.guestLocale || 'mn',
        status: 'requested',
        createdAt: new Date().toISOString(),
      }
      await database.collection('reservations').insertOne(reservation)

      // Gmail руу мэдэгдэх. Мэйл амжилтгүй болсон ч захиалга DB-д хадгалагдсан
      // тул зочинд алдаа буцаахгүй — лог үлдээгээд клиентэд дахин оролдох боломж өгнө.
      const mailFields = buildMailFields(reservation, branch, reservation.guestLocale)
      let notified = false
      try {
        notified = await notifyWeb3Forms(mailFields)
      } catch (mailErr) {
        console.error('Web3Forms notify failed:', mailErr?.message || mailErr)
      }

      // Never expose reservation lists / other guests' PII from public endpoints.
      // `notify` бол зочны өөрийнх нь оруулсан мэдээлэл — өөр зочны PII энд байхгүй.
      return cors(NextResponse.json({
        id: reservation.id,
        status: 'requested',
        phone: branch.phone,
        notified,
        ...(notified ? {} : { notify: mailFields }),
      }))
    }

    return cors(NextResponse.json({ error: `Route ${route} not found` }, { status: 404 }))
  } catch (error) {
    console.error('API Error:', error)
    return cors(NextResponse.json({ error: 'INTERNAL' }, { status: 500 }))
  }
}

export const GET = handleRoute
export const POST = handleRoute
export const PUT = handleRoute
export const DELETE = handleRoute
export const PATCH = handleRoute
