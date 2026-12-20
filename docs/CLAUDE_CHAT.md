# Claude（チャット）との連携手順

Claude は次のリポジトリを読み書きする: `Blackeggss/study-planner-data`（非公開）

## 自動分散を頼むとき
1. アプリで「同期」を押す（最新の状態を state.json に上げる）。
2. チャットで「分散して」と頼む。
3. Claude は `data/state.json` を読み、`src/scheduler/allocate.ts` と同じ規則を土台に、
   今日から期日までの予定を作り、**1週間先までの Block** を `proposals/<日時>-<短い名前>.json` に書く。
   - 動かしてよいのは `locked=false` かつ `status='planned'` かつ未来の study Block だけ。
   - 既存 Block を動かすときは同じ id を使う（プレビューで「移動」と表示される）。
   - 入りきらない課題は `notes` に不足量を書く。
4. アプリで提案を開き、プレビューを見て「反映」。

## 画像から予定を作るとき
1. チャットに画像（課題プリント・教材の目次など）を貼る。
2. Claude は読み取った内容で埋まらない項目（期日・1回の量・優先度など）だけ質問する。
3. 回答をもとに `tasks`（必要なら `blocks`）を入れた提案ファイルを置く。

## データの書き方のコツ

- **勉強可能時間**: `upsert.studyWindows`。提案に含めた曜日は、その曜日の既存の時間帯を丸ごと置き換える。
- **固定予定**: 毎週のものは `fixedRules`（アプリが2週間先まで日ごとに展開）。祝日・休校日は `exceptDates`、A/B週は `everyNWeeks: 2` と `anchorDate`（A週とB週で1週ずらす）。一度きりのものは `kind: 'fixed'` の Block。
- **時刻の決まった勉強**（起床後に単語10分など）: `fixedRules` に `kind: 'study'`（記録に数えられる）。
- **期日に時刻がある**: Task の `dueTime: '13:00'`。
- **毎日やる課題**（英語を毎日45分など）: Task の `daily: { minutes: 45, weekdays?: [...] }`。量は使わない（`totalAmount` は 0 でよい）。
- **1回を分ける／同じ日にもう一度**: Task の `split: [45, 30]`、解いて解き直すなら `split: [60, 60]`。
- **「授業の前日に予習」のような依存**: 専用の項目はない。授業ごとに Task を分け、`startDate = dueDate = 前日` にする。
- **教科を足す**: `upsert.subjects` に追加（例 `{ id: 'subj-9', name: '数学Ⅲ', color: 'var(--subj-3)', order: 8 }`）。

## 提案ファイルの形式
`src/proposals/types.ts` の `Proposal` を参照。レコードは完全な形で書き、`updatedAt` は書いた時刻。
