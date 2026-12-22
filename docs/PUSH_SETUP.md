# 「次の予定」通知の設定（アプリを閉じていても届くようにする）

通知サーバーは `push-worker/`（Cloudflare Worker、無料枠）。1分ごとに、開始時刻が来た予定を Web Push で送る。
アプリは予定が変わるたびに、これから48時間の予定の開始時刻をサーバーへ送っておく。

## 最初の1回（Cloudflare とGitHubの設定）
1. https://dash.cloudflare.com/sign-up で無料アカウントを作る
2. 左メニュー「Workers & Pages」を一度開き、workers.dev のサブドメイン（URLの一部になる名前）を決める
3. 右上のアイコン →「My Profile」→「API Tokens」→「Create Token」→ テンプレート「Edit Cloudflare Workers」→ そのまま作成してトークンをコピー
4. 「Workers & Pages」の画面右側にある「Account ID」をコピー
5. GitHub の study-planner →「Settings」→「Secrets and variables」→「Actions」
   - 「Secrets」タブで New repository secret を2つ: `CLOUDFLARE_API_TOKEN`（3のトークン）、`CLOUDFLARE_ACCOUNT_ID`（4のID）
   - 「Variables」タブで New repository variable: `PUSH_WORKER_ENABLED` = `true`
6. 「Actions」→「通知サーバー（Cloudflare Worker）をデプロイ」→「Run workflow」
7. 終わったらログに出る `https://study-planner-push.<サブドメイン>.workers.dev` が通知サーバーの URL（このプロジェクトでは https://study-planner-push.blackeggs-webar.workers.dev ）

## 端末ごと
- iPhone: Safari で開いたものではなく、ホーム画面に追加したアプリから「同期・提案」→「次の予定の通知」に URL を入れて「通知を有効にする」→ 許可 →「テスト通知」
- PC も同じ手順で有効にできる

## できないこと
- iPhone のロック画面の「計測中」表示（ライブアクティビティ）は、App Store のアプリだけが使える機能で、PWA では出せない
- 通知サーバーへ予定を送れるのはオンラインのときだけ。オフラインで予定を変えた分は、次にオンラインになるまで通知に反映されない
