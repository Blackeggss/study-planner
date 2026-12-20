import type { Block, FixedRule, StudyWindow, Subject, Task } from '../model/types'

/**
 * Claude（チャット）からアプリへの変更提案。proposals/<id>.json に置かれ、
 * アプリはプレビュー（追加=緑の縁 / 移動=旧位置を点線 / 削除=取り消し線）を出して、ワンタップで反映する。
 * upsert の各レコードは完全な形で書く。id が既存なら置き換え、無ければ追加。
 */
export interface Proposal {
  kind: 'proposal'
  schemaVersion: 1
  id: string
  createdAt: string
  /** 一覧に出す一行説明（例: 「数学青チャートを1/17までに分散」） */
  summary: string
  /** 画像読み取り時など、Claude が置いた前提や補った値の説明 */
  notes?: string[]
  upsert: {
    subjects?: Subject[]
    tasks?: Task[]
    blocks?: Block[]
    fixedRules?: FixedRule[]
    /** 曜日ごとの勉強可能時間帯。指定した曜日の既存の時間帯は置き換える */
    studyWindows?: StudyWindow[]
  }
  /** 削除する Block の id（墓石にする） */
  removeBlockIds?: string[]
}
