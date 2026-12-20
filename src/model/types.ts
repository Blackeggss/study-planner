/**
 * データモデル。全レコードは id / updatedAt / deleted を持ち、
 * 同期はレコード単位の「新しい updatedAt が勝つ」マージで行う（src/sync/merge.ts）。
 * 時刻はすべて ISO 8601 文字列（端末のローカル時刻オフセット付き）。日付は 'YYYY-MM-DD'。
 */

export interface BaseRecord {
  id: string
  updatedAt: string
  /** 削除は墓石（tombstone）。同期先にも削除を伝えるため物理削除しない */
  deleted?: boolean
}

export interface Subject extends BaseRecord {
  name: string
  /** 教科色（デザインガイドの8色から） */
  color: string
  order: number
}

/** 量の単位。ページ・問題・章・分など複数対応 */
export interface Unit {
  /** 表示名: 'ページ' | '問' | '章' | '回' など自由入力 */
  label: string
  /** 1単位あたりの所要分（見積もり）。実績から補正していく */
  minutesPerUnit: number
}

/** やるべきこと（教材・課題）。これを Block に分割して配置する */
export interface Task extends BaseRecord {
  title: string
  subjectId: string | null
  unit: Unit
  /** 全体量（例: 120 ページ） */
  totalAmount: number
  /** 済みの量（完了 Block から自動集計。手動上書き可） */
  doneAmount: number
  /** 1回あたりの量（例: 10 ページ） */
  amountPerSession: number
  /** 1〜5 */
  priority: number
  /** 1〜5 */
  difficulty: number
  /** 開始可能日（任意） */
  startDate?: string
  /** 期日 'YYYY-MM-DD' */
  dueDate: string
  memo?: string
}

export type BlockKind = 'study' | 'fixed' | 'review' | 'other'
export type BlockStatus = 'planned' | 'done' | 'skipped'

/** タイムライン上の1コマ */
export interface Block extends BaseRecord {
  kind: BlockKind
  title: string
  taskId: string | null
  subjectId: string | null
  start: string
  end: string
  /** この Block でこなす量（study のとき） */
  amount?: number
  status: BlockStatus
  /** 実際にやった分。未入力なら end-start を使う（時刻が過ぎた予定は「やった」扱い） */
  actualMinutes?: number
  /** 手動で動かした / 固定にした Block は自動分散で動かさない */
  locked: boolean
  /** どこから生まれたか（固定予定ルールの展開・自動分散・手動） */
  source: 'manual' | 'rule' | 'auto' | 'claude'
  ruleId?: string
}

/** 曜日ごとの固定予定（時間割など）。日付ごとの Block に展開され、展開後は個別に移動可 */
export interface FixedRule extends BaseRecord {
  title: string
  /** 0=日 … 6=土 */
  weekdays: number[]
  startTime: string // 'HH:mm'
  endTime: string
  validFrom?: string
  validUntil?: string
  subjectId?: string | null
}

/** 曜日ごとの「勉強に使える時間帯」。ここから固定予定を引いた残りが空き枠 */
export interface StudyWindow extends BaseRecord {
  weekday: number
  startTime: string
  endTime: string
}

export interface Settings {
  id: 'settings'
  updatedAt: string
  /** 1日の区切り（'00:00' なら0時で翌日扱い） */
  dayStartsAt: string
  theme: 'system' | 'light' | 'dark'
  /** 自動分散の1コマの最小・最大（分） */
  minBlockMinutes: number
  maxBlockMinutes: number
  /** コマ間の休憩（分） */
  breakMinutes: number
  /** プレビュー表示範囲（日） */
  previewDays: number
}

export const DEFAULT_SETTINGS: Settings = {
  id: 'settings',
  updatedAt: new Date(0).toISOString(),
  dayStartsAt: '00:00',
  theme: 'system',
  minBlockMinutes: 20,
  maxBlockMinutes: 90,
  breakMinutes: 10,
  previewDays: 7,
}

/**
 * ストップウォッチで計った1区間。題名を切り替えると区間が分かれる。
 * 記録はストップウォッチの区間が最優先で、計っていない時間だけ予定（Block）から数える。
 */
export interface TimerSession extends BaseRecord {
  title: string
  blockId: string | null
  taskId: string | null
  subjectId: string | null
  start: string
  /** 計測中は null */
  end: string | null
  /** 予定終了を超えた通知を出したか（重複通知を防ぐ） */
  overrunNotified?: boolean
}

/** 同期・Claude 連携でやり取りする丸ごとの状態 */
export interface Snapshot {
  schemaVersion: 1
  exportedAt: string
  subjects: Subject[]
  tasks: Task[]
  blocks: Block[]
  fixedRules: FixedRule[]
  studyWindows: StudyWindow[]
  timers: TimerSession[]
  settings: Settings
}
