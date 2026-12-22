import { useEffect } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { loadPush, uploadSchedule } from './push'

/**
 * 予定が変わったら（少し待ってから）通知サーバーへ送り直す。
 * 通知サーバーを設定していないときは、アプリを開いている間だけ予定の開始時に端末内で通知する。
 */
export function useNextNotice() {
  const version = useLiveQuery(async () => {
    const latest = await db.blocks.orderBy('updatedAt').last()
    return `${await db.blocks.count()}:${latest?.updatedAt ?? ''}`
  }, [])

  // 予定の変更 → 30秒待ってまとめて送る（無料枠の書き込み回数を節約）
  useEffect(() => {
    if (!loadPush()) return
    const t = setTimeout(() => void uploadSchedule().catch(() => {}), 30_000)
    return () => clearTimeout(t)
  }, [version])

  // オンラインに戻ったとき・1時間ごと（48時間先までの範囲を前へずらす）
  useEffect(() => {
    const send = () => void uploadSchedule().catch(() => {})
    send()
    addEventListener('online', send)
    const id = setInterval(send, 3600_000)
    return () => {
      removeEventListener('online', send)
      clearInterval(id)
    }
  }, [])

  // 通知サーバーなし: 開いている間だけ、端末内で通知
  useEffect(() => {
    const check = async () => {
      if (loadPush() || !('Notification' in window) || Notification.permission !== 'granted') return
      const now = Date.now()
      const started = await db.blocks
        .where('start')
        .between(new Date(now - 30_000).toISOString(), new Date(now).toISOString(), false, true)
        .filter((b) => !b.deleted && b.kind !== 'fixed' && b.status === 'planned')
        .toArray()
      const reg = await navigator.serviceWorker?.getRegistration()
      for (const b of started) {
        const body = `${new Date(b.start).toTimeString().slice(0, 5)} からの予定を始める時間です`
        if (reg) await reg.showNotification(b.title, { body, tag: `start-${b.id}` })
        else new Notification(b.title, { body, tag: `start-${b.id}` })
      }
    }
    const id = setInterval(check, 30_000)
    return () => clearInterval(id)
  }, [])
}
