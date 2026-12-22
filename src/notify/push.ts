import { db } from '../db/db'
import { addDays, at, dateKey } from '../model/time'

/**
 * 「次の予定」の通知。
 * - 通知サーバー（push-worker/ の Cloudflare Worker）を設定すると、アプリを閉じていても届く。
 *   アプリはこれから48時間の予定の開始時刻をサーバーへ送っておき、サーバーが時刻になったら送る。
 * - 設定していないときは、アプリを開いている間だけ端末内で通知する（useLocalNextNotice）。
 */
const KEY = 'study-planner:push'
const SENT_HASH = 'study-planner:push-hash'

export interface PushConfig {
  url: string
  key: string
}

export function loadPush(): PushConfig | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null')
  } catch {
    return null
  }
}

const b64ToBytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
const randomKey = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(18)))).replace(/\+/g, '-').replace(/\//g, '_')

export async function enablePush(rawUrl: string): Promise<PushConfig> {
  const url = rawUrl.trim().replace(/\/+$/, '')
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    throw new Error('この環境では通知を受け取れません。iPhone はホーム画面に追加したアプリから設定してください')
  }
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('通知が許可されませんでした')
  const { publicKey } = await (await fetch(`${url}/vapid`)).json()
  const reg = await navigator.serviceWorker.ready
  const old = await reg.pushManager.getSubscription()
  if (old) await old.unsubscribe()
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(publicKey) })
  const cfg = { url, key: loadPush()?.key ?? randomKey() }
  const res = await fetch(`${url}/subscribe`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ key: cfg.key, subscription: sub.toJSON() }),
  })
  if (!res.ok) throw new Error(`登録に失敗しました（${res.status}）`)
  localStorage.setItem(KEY, JSON.stringify(cfg))
  localStorage.removeItem(SENT_HASH)
  await uploadSchedule(true)
  return cfg
}

export async function disablePush() {
  const reg = await navigator.serviceWorker?.ready
  await (await reg?.pushManager.getSubscription())?.unsubscribe()
  localStorage.removeItem(KEY)
}

export async function testPush() {
  const cfg = loadPush()
  if (!cfg) return
  const res = await fetch(`${cfg.url}/test`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: cfg.key }) })
  if (!res.ok) throw new Error(`テスト送信に失敗しました（${res.status}）`)
}

const hm = (iso: string) => new Date(iso).toTimeString().slice(0, 5)

/** これから48時間の勉強予定の開始時刻をサーバーへ送る（変わっていなければ送らない） */
export async function uploadSchedule(force = false) {
  const cfg = loadPush()
  if (!cfg || !navigator.onLine) return
  const now = new Date()
  const until = at(addDays(dateKey(now), 2), '00:00').toISOString()
  const blocks = await db.blocks
    .where('start')
    .between(now.toISOString(), until)
    .filter((b) => !b.deleted && b.kind !== 'fixed' && b.status === 'planned')
    .sortBy('start')
  const items = blocks.map((b) => ({ at: b.start, title: `${b.title}`, body: `${hm(b.start)}〜${hm(b.end)} の予定を始める時間です` }))
  const hash = JSON.stringify(items)
  if (!force && localStorage.getItem(SENT_HASH) === hash) return
  const res = await fetch(`${cfg.url}/schedule`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ key: cfg.key, items }),
  })
  if (res.ok) localStorage.setItem(SENT_HASH, hash)
}
