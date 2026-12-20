import type { Block } from '../model/types'

export type Change =
  | { type: 'add'; after: Block }
  | { type: 'move'; before: Block; after: Block }
  | { type: 'remove'; before: Block }

/**
 * 旧い予定と新しい予定を「同じ課題の n 回目同士」で対応づけ、プレビュー用の差分にする。
 * move の after は旧 id を引き継ぐ（同期時に余計な削除・追加を出さないため）。
 */
export function diffBlocks(before: Block[], after: Block[]): Change[] {
  const key = (b: Block) => b.taskId ?? `title:${b.title}`
  const group = (xs: Block[]) => {
    const m = new Map<string, Block[]>()
    for (const b of [...xs].sort((x, y) => x.start.localeCompare(y.start))) {
      const k = key(b)
      m.set(k, [...(m.get(k) ?? []), b])
    }
    return m
  }
  const gb = group(before)
  const ga = group(after)
  const changes: Change[] = []
  for (const k of new Set([...gb.keys(), ...ga.keys()])) {
    const bs = gb.get(k) ?? []
    const as = ga.get(k) ?? []
    const n = Math.max(bs.length, as.length)
    for (let i = 0; i < n; i++) {
      const b = bs[i]
      const a = as[i]
      if (b && a) {
        if (b.start !== a.start || b.end !== a.end || b.amount !== a.amount) {
          changes.push({ type: 'move', before: b, after: { ...a, id: b.id } })
        }
      } else if (a) changes.push({ type: 'add', after: a })
      else if (b) changes.push({ type: 'remove', before: b })
    }
  }
  return changes.sort((x, y) => startOf(x).localeCompare(startOf(y)))
}

const startOf = (c: Change) => (c.type === 'remove' ? c.before.start : c.after.start)
