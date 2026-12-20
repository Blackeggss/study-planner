# study-planner

大学受験向けの勉強スケジュール PWA。設計は docs/ARCHITECTURE.md、チャット連携は docs/CLAUDE_CHAT.md。

- `npm run dev` / `npm test` / `npm run build`
- 自動分散は `src/scheduler` の純粋関数。変更したらテストを足す。
- UI はモノクロ基調・教科色のみ彩度・角丸4px・影なし・1px罫線。紫、グラデーション、すりガラス、絵文字、カードの入れ子は使わない。
- ユーザーは高校2年生で、難しい部分を自分でも実装する。コードは読みやすさ優先、コメントは日本語。
