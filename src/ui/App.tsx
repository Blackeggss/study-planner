import { useState } from 'react'
import { dateKey } from '../model/time'
import { Stopwatch } from './Stopwatch'
import { SyncPanel } from './SyncPanel'
import { Timeline } from './Timeline'
import { useOnline } from './useOnline'

type Tab = 'today' | 'timeline' | 'records' | 'add'

/** 画面の骨組み。PC=3列、iPhone=1列＋下部タブ */
export function App() {
  const [tab, setTab] = useState<Tab>('timeline')
  const [syncOpen, setSyncOpen] = useState(false)
  const online = useOnline()
  const today = dateKey(new Date())
  return (
    <div className="app">
      <header className="topbar">
        <h1>勉強計画</h1>
        <span className="spacer" />
        {!online && <span className="offline">オフライン（Claude連携・同期は停止中）</span>}
        <Stopwatch />
        <button onClick={() => setSyncOpen(true)}>同期・提案</button>
      </header>
      {syncOpen ? (
        <main style={{ overflow: 'auto' }}>
          <SyncPanel onClose={() => setSyncOpen(false)} />
        </main>
      ) : (
      <main className="columns">
        <section className={tab === 'today' ? 'active' : ''}>
          <h2>今日やること</h2>
          {/* TODO: 課題ごとの今日の量と所要時間、完了チェック */}
        </section>
        <section className={tab === 'timeline' ? 'active' : ''}>
          <Timeline date={today} />
        </section>
        <section className={tab === 'records' ? 'active' : ''}>
          <h2>記録</h2>
          {/* TODO: 教科別割合・推移・今日の時間帯 */}
        </section>
      </main>
      )}
      <nav className="tabs">
        {(
          [
            ['today', '今日'],
            ['timeline', '予定表'],
            ['records', '記録'],
            ['add', '追加'],
          ] as const
        ).map(([k, l]) => (
          <button key={k} aria-current={tab === k} onClick={() => setTab(k)}>
            {l}
          </button>
        ))}
      </nav>
    </div>
  )
}
