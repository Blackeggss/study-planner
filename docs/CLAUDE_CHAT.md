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

## 提案ファイルの形式
`src/proposals/types.ts` の `Proposal` を参照。レコードは完全な形で書き、`updatedAt` は書いた時刻。
