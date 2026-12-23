/**
 * 勉強計画の通知サーバー（Cloudflare Worker）。
 *
 * - アプリは通知を受け取る端末を登録し（POST /subscribe）、これから先の予定の開始時刻を送っておく（POST /schedule）
 * - 1分ごとの cron で、開始時刻が来た予定の通知を Web Push で送る
 *   → iPhone でアプリを閉じていても届く（ホーム画面に追加したアプリで通知を許可している場合）
 * - 送る鍵（VAPID）は初回に自動で作って KV に保存する。秘密の値を手で設定する必要はない
 */
import { buildPushHTTPRequest } from '@pushforge/builder'

interface Env {
  PUSH: KVNamespace
}

interface PushSubscriptionJSON {
  endpoint: string
  keys: { p256dh: string; auth: string }
}

interface Item {
  /** 通知する時刻（ISO） */
  at: string
  title: string
  body: string
}

interface DeviceRecord {
  subscription: PushSubscriptionJSON
  items: Item[]
  /** ここまでの時刻の通知は送り終えた */
  sentUpTo: string
  updatedAt: string
}

/** 登録できる端末の上限（他人に使われても無料枠を使い切らないように） */
const MAX_DEVICES = 6
/** 遅れて届いても意味がない通知は捨てる（分） */
const STALE_MINUTES = 10

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
}
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', ...cors } })

const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

/**
 * KV の使い方（無料枠: 読み取り 10万回/日、書き込み・削除・一覧 各1,000回/日）
 * - 端末の情報はすべて 'devices' という1つのキーにまとめる。一覧取得（list）は使わない
 * - 1分ごとの cron は 'devices' を1回読むだけ（1日 1,440 回の読み取り）。書き込みは通知を送ったときだけ
 * - VAPID 鍵は Worker が動いている間はメモリに持っておき、読み取りを減らす
 */
type Devices = Record<string, DeviceRecord>

async function loadDevices(env: Env): Promise<Devices> {
  const all = await env.PUSH.get<Devices>('devices', 'json')
  if (all) return all
  // 旧形式（dev:<key> を端末ごとに保存）からの移行。一度だけ
  const migrated: Devices = {}
  const { keys } = await env.PUSH.list({ prefix: 'dev:' })
  for (const { name } of keys) {
    const rec = await env.PUSH.get<DeviceRecord>(name, 'json')
    if (rec) migrated[name.slice(4)] = rec
  }
  await env.PUSH.put('devices', JSON.stringify(migrated))
  for (const { name } of keys) await env.PUSH.delete(name)
  return migrated
}
const saveDevices = (env: Env, d: Devices) => env.PUSH.put('devices', JSON.stringify(d))

let vapidCache: { privateJWK: JsonWebKey; publicKey: string } | null = null

/** VAPID 鍵（なければ作る） */
async function vapid(env: Env): Promise<{ privateJWK: JsonWebKey; publicKey: string }> {
  if (vapidCache) return vapidCache
  const saved = await env.PUSH.get<{ privateJWK: JsonWebKey; publicKey: string }>('vapid', 'json')
  if (saved) return (vapidCache = saved)
  const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair
  const privateJWK = (await crypto.subtle.exportKey('jwk', pair.privateKey)) as JsonWebKey
  const raw = new Uint8Array((await crypto.subtle.exportKey('raw', pair.publicKey)) as ArrayBuffer)
  const v = { privateJWK, publicKey: b64url(raw) }
  await env.PUSH.put('vapid', JSON.stringify(v))
  return (vapidCache = v)
}

const validKey = (k: unknown): k is string => typeof k === 'string' && /^[A-Za-z0-9_-]{16,64}$/.test(k)

async function handle(req: Request, env: Env): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors })
  const url = new URL(req.url)

  if (req.method === 'GET' && url.pathname === '/vapid') return json({ publicKey: (await vapid(env)).publicKey })

  if (req.method === 'POST' && url.pathname === '/subscribe') {
    const { key, subscription } = (await req.json()) as { key: unknown; subscription: PushSubscriptionJSON }
    if (!validKey(key) || !subscription?.endpoint || !subscription.keys?.p256dh) return json({ error: 'bad request' }, 400)
    const devices = await loadDevices(env)
    const prev = devices[key]
    if (!prev && Object.keys(devices).length >= MAX_DEVICES) return json({ error: 'too many devices' }, 403)
    devices[key] = { subscription, items: prev?.items ?? [], sentUpTo: new Date().toISOString(), updatedAt: new Date().toISOString() }
    await saveDevices(env, devices)
    return json({ ok: true })
  }

  if (req.method === 'POST' && url.pathname === '/schedule') {
    const { key, items } = (await req.json()) as { key: unknown; items: Item[] }
    if (!validKey(key) || !Array.isArray(items)) return json({ error: 'bad request' }, 400)
    const devices = await loadDevices(env)
    const existing = devices[key]
    if (!existing) return json({ error: 'not subscribed' }, 404)
    const next = items
      .filter((i) => typeof i.at === 'string' && typeof i.title === 'string')
      .slice(0, 300)
      .map((i) => ({ at: new Date(i.at).toISOString(), title: i.title.slice(0, 120), body: String(i.body ?? '').slice(0, 200) }))
    // 中身が変わっていなければ書き込まない（書き込みは1日1,000回まで）
    if (JSON.stringify(next) !== JSON.stringify(existing.items)) {
      existing.items = next
      existing.updatedAt = new Date().toISOString()
      await saveDevices(env, devices)
    }
    return json({ ok: true, count: next.length })
  }

  if (req.method === 'POST' && url.pathname === '/test') {
    const { key } = (await req.json()) as { key: unknown }
    if (!validKey(key)) return json({ error: 'bad request' }, 400)
    const rec = (await loadDevices(env))[key]
    if (!rec) return json({ error: 'not subscribed' }, 404)
    const status = await send(env, rec.subscription, { title: '通知のテスト', body: '予定の開始時刻にこのように届きます' })
    return json({ ok: status < 300, status })
  }

  return json({ error: 'not found' }, 404)
}

async function send(env: Env, subscription: PushSubscriptionJSON, payload: { title: string; body: string }): Promise<number> {
  const { privateJWK } = await vapid(env)
  const { endpoint, headers, body } = await buildPushHTTPRequest({
    privateJWK: privateJWK as never,
    subscription,
    message: { payload, adminContact: 'mailto:noreply@example.com', options: { ttl: 600, urgency: 'high' } },
  })
  const res = await fetch(endpoint, { method: 'POST', headers, body })
  return res.status
}

/** 1分ごと: 開始時刻が来た予定を通知する（KV は読み取り1回、送ったときだけ書き込み1回） */
async function tick(env: Env) {
  const now = new Date()
  const devices = await loadDevices(env)
  let changed = false
  for (const [key, rec] of Object.entries(devices)) {
    const due = rec.items.filter((i) => i.at > rec.sentUpTo && new Date(i.at) <= now)
    if (!due.length) continue
    changed = true
    for (const i of due) {
      if (now.getTime() - new Date(i.at).getTime() > STALE_MINUTES * 60000) continue
      const status = await send(env, rec.subscription, { title: i.title, body: i.body })
      // 404/410 = 端末側で通知が解除された
      if (status === 404 || status === 410) {
        delete devices[key]
        break
      }
    }
    if (devices[key]) {
      rec.sentUpTo = now.toISOString()
      rec.items = rec.items.filter((i) => new Date(i.at) > now)
    }
  }
  if (changed) await saveDevices(env, devices)
}

export default {
  fetch: (req: Request, env: Env) => handle(req, env).catch((e) => json({ error: String(e) }, 500)),
  scheduled: (_: ScheduledController, env: Env, ctx: ExecutionContext) => ctx.waitUntil(tick(env)),
} satisfies ExportedHandler<Env>

