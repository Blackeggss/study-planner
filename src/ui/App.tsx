import { useCallback, useState } from 'react'
import { dateKey } from '../model/time'
import { DayNav } from './DayNav'
import { Records } from './Records'
import { Stopwatch } from './Stopwatch'
import { SyncPanel } from './SyncPanel'
import { Timeline } from './Timeline'
import { TodoList } from './TodoList'
import { useOnline } from './useOnline'
import { NowPlaying } from './NowPlaying'
import { useStopwatch } from '../timer/useStopwatch'
import { useNextNotice } from '../notify/useNextNotice'

type Tab = 'todo' | 'timeline' | 'records'

/** PC=3列（やること・タイムライン・記録）、iPhone=1列＋下部タブ。日付は3つで共通 */
export function App() {
  const [tab, setTab] = useState<Tab>('timeline')
  const [syncOpen, setSyncOpen] = useState(false)
  const [date, setDateState] = useState(() => dateKey(new Date()))
  const setDate = useCallback((d: string) => setDateState(d), [])
  const online = useOnline()
  const sw = useStopwatch()
  useNextNotice()

  return (
    <div className="app">
      <header className="topbar">
        <h1>勉強計画</h1>
        {!online && <span className="offline">オフライン</span>}
        <span className="spacer" />
        <button className="sync-btn" onClick={() => setSyncOpen((v) => !v)} aria-pressed={syncOpen} title="同期とClaudeからの提案">
          同期・提案
        </button>
        <Stopwatch sw={sw} />
      </header>
      <NowPlaying sw={sw} />
      {syncOpen ? (
        <main style={{ overflow: 'auto' }}>
          <SyncPanel onClose={() => setSyncOpen(false)} />
        </main>
      ) : (
        <main className="main">
          <DayNav date={date} onChange={setDate} />
          <div className="columns">
            <section className={`col col-todo${tab === 'todo' ? ' active' : ''}`}>
              <h2>やること</h2>
              <TodoList date={date} />
            </section>
            <section className={`col col-timeline${tab === 'timeline' ? ' active' : ''}`}>
              <Timeline date={date} onChangeDate={setDate} />
            </section>
            <section className={`col col-records${tab === 'records' ? ' active' : ''}`}>
              <h2>記録</h2>
              <Records date={date} />
            </section>
          </div>
        </main>
      )}
      <nav className="tabs">
        {(
          [
            ['todo', 'やること'],
            ['timeline', '予定表'],
            ['records', '記録'],
          ] as const
        ).map(([k, l]) => (
          <button
            key={k}
            aria-current={tab === k && !syncOpen}
            onClick={() => {
              setSyncOpen(false)
              setTab(k)
            }}
          >
            {l}
          </button>
        ))}
      </nav>
    </div>
  )
}
