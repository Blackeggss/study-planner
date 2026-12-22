import { useEffect, useState } from 'react'
import { applyProposal, previewProposal } from '../proposals/apply'
import type { Change } from '../scheduler/diff'
import { deleteProposal } from '../sync/github'
import { DEFAULT_REPO, loadConfig, saveConfig } from '../sync/config'
import { runSync, type ProposalEntry } from '../sync/runSync'
import { useOnline } from './useOnline'
import { disablePush, enablePush, loadPush, testPush } from '../notify/push'

const TOKEN_URL = 'https://github.com/settings/personal-access-tokens/new'

/** 同期の設定・実行と、Claude からの提案の一覧・プレビュー・反映 */
export function SyncPanel({ onClose }: { onClose: () => void }) {
  const online = useOnline()
  const [cfg, setCfg] = useState(loadConfig)
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [proposals, setProposals] = useState<ProposalEntry[] | null>(null)
  const [open, setOpen] = useState<ProposalEntry | null>(null)

  const sync = async () => {
    if (!cfg) return
    setBusy(true)
    setError(null)
    try {
      setProposals(await runSync(cfg))
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    if (cfg && online) void sync()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cfg])

  if (open && cfg) {
    return (
      <ProposalPreview
        entry={open}
        onBack={() => setOpen(null)}
        onDone={async (apply) => {
          setBusy(true)
          setError(null)
          try {
            if (apply) await applyProposal(open.proposal)
            await deleteProposal(cfg, open.path, open.sha)
            setOpen(null)
            await sync()
          } catch (e) {
            setError(e instanceof Error ? e.message : String(e))
          } finally {
            setBusy(false)
          }
        }}
        busy={busy}
        error={error}
      />
    )
  }

  return (
    <div className="panel">
      <div className="panel-head">
        <h2>同期と提案</h2>
        <button onClick={onClose}>閉じる</button>
      </div>

      {!cfg ? (
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault()
            const c = { ...DEFAULT_REPO, token: token.trim() }
            saveConfig(c)
            setCfg(c)
          }}
        >
          <p>
            同期にはこの端末ごとに GitHub のトークンが1つ必要です。
            <a href={TOKEN_URL} target="_blank" rel="noreferrer">
              トークン作成ページ
            </a>
            で次のように作り、下に貼り付けてください。
          </p>
          <ol>
            <li>Repository access:「Only select repositories」→ {DEFAULT_REPO.repo}</li>
            <li>Permissions → Repository permissions → Contents:「Read and write」</li>
            <li>Expiration は長め（例 1年）でかまいません</li>
          </ol>
          <input type="password" value={token} onChange={(e) => setToken(e.target.value)} placeholder="github_pat_…" autoComplete="off" />
          <button className="primary" disabled={!token.trim()}>
            保存して同期
          </button>
        </form>
      ) : (
        <>
          <div className="row">
            <button className="primary" onClick={sync} disabled={busy || !online}>
              {busy ? '同期中…' : '今すぐ同期'}
            </button>
            {!online && <span className="muted">オフラインのため同期できません</span>}
            <span className="spacer" />
            <button
              onClick={() => {
                saveConfig(null)
                setCfg(null)
                setProposals(null)
              }}
            >
              トークンを削除
            </button>
          </div>
          {error && <p className="warn">エラー: {error}</p>}

          <h2>Claude からの提案</h2>
          {proposals === null ? (
            <p className="muted">同期すると表示されます</p>
          ) : proposals.length === 0 ? (
            <p className="muted">新しい提案はありません</p>
          ) : (
            <ul className="list">
              {proposals.map((p) => (
                <li key={p.path}>
                  <button className="list-item" onClick={() => setOpen(p)}>
                    <span>{p.proposal.summary}</span>
                    <span className="muted">{countLabel(p)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      <PushSettings />
    </div>
  )
}

/** 「次の予定」の通知の設定。通知サーバー（Cloudflare Worker）の URL を入れて有効にする */
function PushSettings() {
  const [cfg, setCfg] = useState(loadPush)
  const [url, setUrl] = useState(cfg?.url ?? 'https://study-planner-push.blackeggs-webar.workers.dev')
  const [msg, setMsg] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const run = async (f: () => Promise<void>) => {
    setBusy(true)
    setMsg(null)
    try {
      await f()
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="push-settings">
      <h2>次の予定の通知</h2>
      {cfg ? (
        <>
          <p className="muted">この端末で有効です。アプリを閉じていても、予定の開始時刻に通知が届きます。</p>
          <div className="row">
            <button disabled={busy} onClick={() => run(async () => { await testPush(); setMsg('テスト通知を送りました') })}>
              テスト通知
            </button>
            <button disabled={busy} onClick={() => run(async () => { await enablePush(cfg.url); setMsg('登録し直しました') })}>
              登録し直す
            </button>
            <span className="spacer" />
            <button className="danger" disabled={busy} onClick={() => run(async () => { await disablePush(); setCfg(null) })}>
              通知をやめる
            </button>
          </div>
        </>
      ) : (
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault()
            void run(async () => setCfg(await enablePush(url)))
          }}
        >
          <p className="muted">
            通知サーバーの URL を入れると、アプリを閉じていても予定の開始時刻に通知が届きます（iPhone はホーム画面に追加したアプリで設定）。
            入れていない間は、アプリを開いているときだけ通知します。
          </p>
          <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://study-planner-push.○○.workers.dev" inputMode="url" />
          <button className="primary" disabled={busy || !url.trim()}>
            通知を有効にする
          </button>
        </form>
      )}
      {msg && <p className={msg.includes('失敗') || msg.includes('でき') ? 'warn' : 'muted'}>{msg}</p>}
    </section>
  )
}

function countLabel(p: ProposalEntry) {
  const u = p.proposal.upsert
  const parts = [
    u.subjects?.length && `教科${u.subjects.length}`,
    u.tasks?.length && `課題${u.tasks.length}`,
    u.fixedRules?.length && `固定ルール${u.fixedRules.length}`,
    u.studyWindows?.length && `勉強可能時間${u.studyWindows.length}`,
    u.blocks?.length && `予定${u.blocks.length}`,
    p.proposal.removeBlockIds?.length && `削除${p.proposal.removeBlockIds.length}`,
  ].filter(Boolean)
  return parts.join('・')
}

const WD = '日月火水木金土'
const day = (iso: string) => {
  const d = new Date(iso)
  return `${d.getMonth() + 1}/${d.getDate()}（${WD[d.getDay()]}）`
}
const hm = (iso: string) => new Date(iso).toTimeString().slice(0, 5)

function ProposalPreview({
  entry,
  onBack,
  onDone,
  busy,
  error,
}: {
  entry: ProposalEntry
  onBack: () => void
  onDone: (apply: boolean) => void
  busy: boolean
  error: string | null
}) {
  const [changes, setChanges] = useState<Change[] | null>(null)
  useEffect(() => {
    void previewProposal(entry.proposal).then(setChanges)
  }, [entry])
  const p = entry.proposal
  const u = p.upsert

  // 日付ごとにまとめる
  const byDay = new Map<string, Change[]>()
  for (const c of changes ?? []) {
    const s = c.type === 'remove' ? c.before.start : c.after.start
    const k = day(s)
    byDay.set(k, [...(byDay.get(k) ?? []), c])
  }

  return (
    <div className="panel">
      <div className="panel-head">
        <button onClick={onBack}>戻る</button>
        <h2>{p.summary}</h2>
      </div>
      {p.notes?.length ? (
        <ul className="notes">
          {p.notes.map((n, i) => (
            <li key={i}>{n}</li>
          ))}
        </ul>
      ) : null}

      {!!u.subjects?.length && <Section title="教科">{u.subjects.map((s) => s.name).join('、')}</Section>}
      {!!u.studyWindows?.length && (
        <Section title="勉強可能時間（含まれる曜日は置き換え）">
          {[0, 1, 2, 3, 4, 5, 6]
            .filter((w) => u.studyWindows!.some((x) => x.weekday === w))
            .map((w) => (
              <div key={w}>
                {WD[w]}：
                {u.studyWindows!
                  .filter((x) => x.weekday === w)
                  .map((x) => `${x.startTime}〜${x.endTime}`)
                  .join('、')}
              </div>
            ))}
        </Section>
      )}
      {!!u.fixedRules?.length && (
        <Section title="固定予定（毎週）">
          {u.fixedRules.map((r) => (
            <div key={r.id}>
              {r.weekdays.map((w) => WD[w]).join('')} {r.startTime}〜{r.endTime} {r.title}
              {r.everyNWeeks && r.everyNWeeks > 1 ? `（${r.everyNWeeks}週ごと）` : ''}
            </div>
          ))}
        </Section>
      )}
      {!!u.tasks?.length && (
        <Section title="課題">
          {u.tasks.map((t) => (
            <div key={t.id}>
              {t.title}　<span className="muted">〜{t.dueDate.slice(5).replace('-', '/')}{t.dueTime ? ` ${t.dueTime}` : ''}</span>
            </div>
          ))}
        </Section>
      )}
      {changes && changes.length > 0 && (
        <Section title="予定の変更">
          {[...byDay].map(([d, cs]) => (
            <div key={d} className="diff-day">
              <div className="diff-date">{d}</div>
              {cs.map((c, i) => (
                <div key={i} className={`diff ${c.type}`}>
                  <span className="diff-mark">{c.type === 'add' ? '追加' : c.type === 'move' ? '移動' : '削除'}</span>
                  {c.type === 'remove' ? (
                    <span>
                      {hm(c.before.start)}〜{hm(c.before.end)} {c.before.title}
                    </span>
                  ) : c.type === 'move' ? (
                    <span>
                      <s className="muted">
                        {day(c.before.start)} {hm(c.before.start)}
                      </s>{' '}
                      → {hm(c.after.start)}〜{hm(c.after.end)} {c.after.title}
                    </span>
                  ) : (
                    <span>
                      {hm(c.after.start)}〜{hm(c.after.end)} {c.after.title}
                    </span>
                  )}
                </div>
              ))}
            </div>
          ))}
        </Section>
      )}

      {error && <p className="warn">エラー: {error}</p>}
      <div className="row sticky-actions">
        <button className="primary" disabled={busy} onClick={() => onDone(true)}>
          {busy ? '反映中…' : '反映する'}
        </button>
        <button disabled={busy} onClick={() => onDone(false)}>
          却下
        </button>
      </div>
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="preview-section">
      <h3>{title}</h3>
      {children}
    </section>
  )
}
