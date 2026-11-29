# 経費DBの停止を伴うalpha.7→alpha.8移行

alpha.8公開後の**未公開の経費サンプル変更**。npmのKoyuki本体・公開済みalpha.8の配布物は変更しない。対象は`examples/expenses-workers`のローカルD1で、既存の実DBには今回適用しない。クラウド本番へのデプロイ・遠隔適用・無停止移行は検証範囲外。

## 保つ意味と境界

| 旧状態 | 変換 | 続行時の意味 |
| --- | --- | --- |
| draft | bytesを維持 | 新規申請時に現在の方針を選ぶ |
| submitted | route=manager-onlyを追加 | 高額でも上長承認だけで完了 |
| approved | approval=manager-onlyを追加 | 当時のapprovedByを維持 |
| returned | bytesを維持 | 再申請時に現在の方針を選ぶ |

id/version/既存の業務情報を維持する。未知フィールド・未知状態・不正値・列とJSONのID/version不一致は移行を止める。検証成功を理由にフィールドを取り除かない。新しいmanager-approved状態を旧データから推測しない。

旧receiptのoperation/fingerprint/value/events、旧outboxのid/type/payload、既存inboxのcontentは変更しない。配送によるoutbox.deliveredの更新は通常の配送処理として別に行う。

`upgrade/migration.ts`は全件を検証し、元のid/version/raw JSONと件数の一致、書込み停止、未配送ゼロをDB側でも再確認する。状態更新・形式の柵・model=8の確定を一つの[D1 batchトランザクション](https://developers.cloudflare.com/d1/worker-api/d1-database/#batch)で行う。途中の失敗は全体をロールバックする。応答が不明なら書込み停止を保ち、再度plan/applyしてmodel=8を確認する。新しい業務要求を発行して代用しない。

`expense_upgrade`のmodelは7/8、writesは0/1。stopはwrites=0にし、receipt INSERTをDBで止める。applyはwrites=0のままmodel=8へ進める。resumeを明示するまで業務書込みを再開しない。切替後は旧v1の三操作名によるreceipt INSERTを永久に拒否する。旧コードを誤再起動しても旧状態を書き戻せない。DBの形式の柵はこのサンプルの最小限の保護であり、全Valibot制約をSQLで再実装するものではない。

## 事前条件

- alpha.7のアプリケーションソースは`3a49b64`、npmパッケージは`koyuki@0.1.0-alpha.7`で固定する。SDK版だけではアプリの処理を固定できない。
- 新しいサンプルはalpha.8と、今回の移行・回復・受信実装を含むソースを使う。
- HTTPの書込み受付、cron、自動再試行を運用側で制御できること。まずingressを止め、処理中要求が完了するまで待つ。応答不明は元のrequestId/入力で回復する。
- Worker/dev・全DB利用プロセスを停止してから、`.wrangler/state`全体を別の場所へコピーする。稼働中のSQLite/WALのファイルコピーをバックアップ扱いしない。コピー元の状態は変更しない。
- 以下のコマンドは**移行用プロジェクトのコピー内**で実行する。設定のDB IDと保存先を旧環境と照合する。最初はコピーだけで一連の復元・移行を完走する。

```sh
cd /absolute/path/to/expense-upgrade-copy
npm install
# このプロジェクトの.wrangler/stateは停止した旧環境からコピーしたもの
npx tsx upgrade/cli.mjs stop --persist-to "$PWD/.wrangler/state/v3"
```

CLIはローカルの保存先を必須にし、remoteBindingsを無効にする。対象DBの必要な列がなければ、停止マーカーを作る前に失敗する。`v3`はgetPlatformProxyに渡す実ストレージディレクトリで、Wrangler CLIの`--persist-to .wrangler/state`とは一段違う。実際のCLI往復でこの対応を検査する。

## v1配送を完了する

旧アプリ・旧受信Workerを、コピーした同じ絶対保存先へ向けて起動する。書込みはDBの柵で拒否され、scheduled配送だけが継続できる。

```sh
# 固定したalpha.7アプリのプロジェクト内で
npx wrangler dev --config wrangler.jsonc --config notifications/wrangler.jsonc \
  --persist-to /absolute/path/to/expense-upgrade-copy/.wrangler/state --test-scheduled
# 別ターミナル。1回で残る場合は配送先を回復してから再度実行する。
curl http://localhost:8787/__scheduled
```

未配送がゼロになるまでapplyしない。通知受信側がコミットして応答だけ失われた場合も、同じイベントID・内容の再配送で重複排除される。到達できない受信先を無視して切り替えない。drain後は旧アプリとcronを停止する。

```sh
# 移行用コピーへ戻って確認
npx wrangler d1 execute koyuki-expenses --local \
  --command 'SELECT count(*) AS pending FROM outbox WHERE delivered=0'
```

期待値はpending=0。旧イベントは削除もv2への変換もしない。新版の通知受信はv1/v2を版別のstrictスキーマで検証し、旧受信と同じ順序で正規化する。同じID・同じ内容だけを再送とし、版や内容が違えば409を返す。

## バックアップと復元試験

停止・drain後の両DBをSQLへexportする。新規の出力パスを指定する。SQLには個人情報が含まれるため、公開・Git追加をしない。

```sh
npx wrangler d1 export koyuki-expenses --local --output /private/backup/expenses.sql
npx wrangler d1 export expense-notifications --local \
  --config notifications-backup.wrangler.jsonc --output /private/backup/inbox.sql
```

`notifications-backup.wrangler.jsonc`はプロジェクト直下に置き、経費と同じ既定`.wrangler/state`から通知DBをexportするための設定。通常の`notifications/wrangler.jsonc`をexportへ渡すと、別の既定保存先から空のDBを取得するおそれがある。通知設定のDB IDを変更するときは、バックアップ設定も合わせる。通常のdev/migrateでは従来どおり明示した共通`--persist-to`を使う。

別の空のプロジェクトに同じソース・設定を置く。`.wrangler/state`をコピーせず、以下でSQLをimportする。

```sh
# 空の復元先プロジェクトで実行。移行対象のDBへは実行しない。
npx wrangler d1 execute koyuki-expenses --local --file /private/backup/expenses.sql
npx wrangler d1 execute expense-notifications --local \
  --config notifications-backup.wrangler.jsonc --file /private/backup/inbox.sql
```

expenses/receipts/outbox/inbox/notificationsの全行を元DBと比較し、trigger定義も復元できていることを確認する。receipt INSERTやinbox INSERTによる業務triggerを、復元時に再実行して更新・通知を二重生成してはならない。自動検証は実際のWrangler export/importで比較する。

## 計画・適用・確認

移行対象コピーのプロジェクトで実行する。planファイルは上書きしない。調査用SQL`upgrade/preflight.sql`は件数の棚卸しであり、全件のstrict検証はplanが行う。

```sh
npx tsx upgrade/cli.mjs plan --persist-to "$PWD/.wrangler/state/v3" --plan /private/upgrade-plan.json
npx tsx upgrade/cli.mjs apply --persist-to "$PWD/.wrangler/state/v3" --plan /private/upgrade-plan.json
```

planは検証した行数とmodel=7を表示する。applyはappliedを返す。計画後に元の値・行数が変わった場合、未配送が残る場合、不正値・DB障害の場合は停止し、書込みを再開しない。成功したapplyの再実行はalready-appliedになる。業務のversionを増やしたりreceiptを追加したりしない。

```sh
npx tsx upgrade/cli.mjs plan --persist-to "$PWD/.wrangler/state/v3" --plan /private/upgrade-verification.json
npx wrangler d1 execute koyuki-expenses --local --command 'SELECT model,writes FROM expense_upgrade'
```

期待値はmodel=8,writes=0。新状態の全件検証と、旧receipt/outbox/inboxの内容不変を確認する。旧クライアントの未解決requestIdを新規要求へ置き換えない。

## 切替と旧要求の回復

新版のアプリ・v1/v2受信を同じ保存先へ向ける。ingressはまだ停止したままにし、構成・認証・DBの確認後に再開する。

```sh
npx tsx upgrade/cli.mjs resume --persist-to "$PWD/.wrangler/state/v3"
```

新しい業務はv2操作（経理承認のみexpense.finance-approve.v1）へ送る。旧要求には、認証付きの読取り専用回復APIを使う。

```sh
curl http://localhost:8787/expenses/expense-1/legacy-receipts/submit \
  -H "Authorization: Bearer $EXPENSE_TOKEN" -H 'Content-Type: application/json' \
  -d '{"requestId":"original-request","expectedVersion":1,"reason":""}'
```

submit/approve/returnを選べる。JWTから確定したactorでreceiptを絞り、operationと`JSON.stringify([id,expectedVersion,reason])`の一致を確認する。reasonは当時の空白も含めて同じ入力を送る。追加で保存された当時の操作者権限・結果の状態・イベントを検証する。approvedBy/returnedByは認証済み操作者と一致し、差し戻し理由は当時の入力をtrimした値と一致することも確認する。結果とイベントを同じ不正な内容へ変更しても受理しない。

- 一致：200、kind=replayedと当時のv1結果。現在の経費状態やv2形式へ置換しない。
- 未認証401、未発見404、入力・操作不一致409、権限拒否403、破損500、DB利用不能503。
- 他人のactor/requestIdは照会できない。bodyでactorを指定できない。
- 回復APIは業務の実行・保存・配送を行わない。missing/利用不能でもv2へフォールバックしない。
- 旧actor/requestIdをv2操作へ送った場合もIdempotencyConflictを維持する。

receiptとinboxの保持期限を、この移行に合わせて短縮しない。

## ロールバック可能な時点

v2の書込み開始前なら、再び全プロセスを停止して、停止前のバックアップと固定旧コードへ戻す手順を試せる。通知inboxはdrain後の記録を保ち、応答喪失で再配送されても通知が増えない状態を維持する。両DBを同じ時点のコピーに戻せば常に安全、と一般化しない。

復元した停止済みmodel=7のバックアップに限り、次で旧書込みを再開できる。

```sh
# 復元先で旧コードを使うことを確認し、新版を停止してから実行
npx tsx upgrade/cli.mjs resume-legacy --persist-to "$PWD/.wrangler/state/v3"
```

これは旧業務ランナーを追加するものではなく、復元DBの停止フラグを解除する管理操作。全件が旧形式で、v2/経理receiptと新形式のtriggerがなく、未配送もゼロであることを検査する。model=8を7へ戻す機能はない。バックアップがstop前で移行マーカーを持たない場合は、復元先でstopを実行してから使う。

v2書込みの有無はreceiptの操作名（expense.submit.v2、expense.approve.v2、expense.return.v2、expense.finance-approve.v1）を照会する。1件でも新しい確定処理があれば、旧コードを再配置したり古いバックアップへ戻したりしない。書込みを停止して、状態・receipt・outbox・inboxを照合する前進修復へ切り替える。新requestIdでの無条件な再実行はしない。

## 範囲と制約

運用者がingress停止・処理中要求の終了・プロセス停止・保存先とバックアップの選択・切替を確認する。自動化するのは全件検証、差分計画、DB書込みの柵、原子的変換、再適用判定、再開、旧receipt回復、版別受信である。

全状態をメモリとJSON引数に載せる小規模サンプル用のツール。D1のサイズ・SQL引数上限を超えたら失敗し、部分適用しない。大規模DBへの分割移行・無停止更新・クラウド本番・実メール等の外部副作用は別設計が必要。

## 検証結果

`npm run test:expenses:upgrade:package`が完走した。固定旧コード`3a49b64`とnpm公開alpha.7で旧状態・receipt・イベント・inboxを生成し、公開alpha.8だけを入れた別プロジェクトで検証した。

- TS7.0.2/6.0.3：型検査、宣言生成とconsumer。DOM・Node・Effect内部の型を利用側へ要求しない。
- 全旧状態・全フィールドの保持、draft/returnedのraw JSON不変、高額旧申請の一段階承認維持、差し戻し後の二段階再申請。
- 未配送時の適用拒否、未知フィールド・状態・不正値・ID/version不一致の拒否、更新途中の例外による全状態/マーカーのロールバック、再適用。
- DB停止、旧コードの書込み拒否、移行マーカー欠落時の書込み拒否、旧形式の直接INSERT拒否。
- 認証済みv1回復、当時の結果、再起動・再接続、入力/操作/他人のactorの拒否、未発見・破損・利用不能の区別。receiptの既存値は不変。
- v1配送応答喪失の再配送、v1/v2受信、同一IDの内容/版不一致拒否、既存inbox/outboxの内容不変。
- 実際のWrangler export/importで全5テーブルを比較。停止マーカーとtriggerを含むバックアップを復元し、resume-legacy後に固定旧版の承認を実行。model=8へのresume-legacyは拒否。
- CLIのstop/plan/apply/resumeが同じ復元先D1を使うこと、通知バックアップ設定と実行用設定のDB IDが一致すること。

既存の`npm run check`、`npm test`（1,395件、skipなし）、`npm run test:expenses:workers`（TS6/7・D1の15群・二Worker CLI）、`npm run test:expenses:upgrade`（3件）も成功した。GitHub CIへ検査コマンドを追加し、後述の実装コミットで全8ジョブの成功を確認した。

最新の移行試験プロジェクトは`artifacts/expense-upgrade-package-latest.txt`、検証ログ・差分・要件監査は`artifacts/expense-upgrade-completion-latest.txt`に保存する。これらはGit管理しない。

クラウド本番・実際の既存DB・大規模DB・実メール・本番cronは未検証。この移行作業でnpm公開・デプロイ・版更新は行っていない。GitHubへの反映は後述のCI記録を参照。

## コミット前の安全性レビュー（2026-11-29）

旧receiptの回復に、構造上は正しい結果とイベントでも、承認者・差し戻し者・差し戻し理由が当時の要求と矛盾する場合の検証漏れを確認した。認証済み操作者との一致と旧ルールのtrim結果を照合し、矛盾をCorruptStorage（500）として拒否するよう修正した。保存済み履歴そのものは修復・変更しない。

新しい回帰試験では、実際のalpha.7が生成したreceiptとイベントを一時的に同じ矛盾へ変更し、回復が拒否されることを検査する。また、計画取得後の有効な業務値の変更を古い計画で適用しようとした場合、ExpenseUpgradePlanChangedで全行を変更せず停止することを直接検査する。回復APIの成功・拒否・未発見・破損・利用不能を通して、expenses/receipts/outbox/inbox/notificationsの全5テーブルが不変であることも比較する。

認証は既存JWT境界を共有し、receipt照会は認証済みactor/requestIdで限定される。変換は元の全件スナップショットをDB内でも照合する一括トランザクションであり、書込み再開まで停止を保つ。通知の版別strict検証、同一IDの内容不一致拒否、実際のexport/importと固定旧コードでの復元は既存試験を維持した。これらの確認範囲では追加の不具合は見つからなかった。

今回再実行した検査はすべて成功した。

| 検査 | 今回の結果 |
| --- | --- |
| npm run check | buildと型検査成功 |
| npm test | 1,395件成功、失敗・skipなし |
| npm run test:expenses:upgrade | 3件成功 |
| npm run test:expenses:upgrade:package | 公開alpha.7/alpha.8、TS6/7・宣言consumer、移行・回復・通知・復元の5検証群成功 |
| npm run test:expenses:workers | TS6/7・宣言consumer、既存15検証群、二WorkerのCLI検証成功 |
| git diff --check | 成功 |

上記の成功は前回のログの流用ではなく、今回の修正後の実行結果。前回の記録は比較用に保持した。最新のWorkers公式資料とworkers-types 5.20261129.1のD1 batch・ExportedHandler契約も確認した。既存SDKのAPI・版番号・lockfileは変更していない。

これはAIによるコードレビューとローカル実行であり、人間の独立レビューではない。本番Cloudflare、既存の実DB、大規模DB、外部通知サービスの検証は行っていない。GitHub CIの結果は以下に分けて記録する。npm公開・本番デプロイは行わない。


## GitHub CIでの確認（2026-11-29）

実装コミット`e964b71d62bf9e45846dca5894db957b6878f99e`をmainへpushし、[Checks実行46236766786](https://github.com/yukiharada1228/koyuki/actions/runs/46236766786)の全8ジョブが成功した。失敗・skipによる検査の省略はなく、CI対応のコード修正は不要だった。

- Core and portable package
- Installed Hono / Workers / D1 expense API
- Installed expense budget and policy change
- Installed consumer and policy change
- Installed TypeScript 6 consumer
- Installed registration adapter
- Installed prisma adapter
- Lecture record consistency

経費Workerジョブでは既存の15検証群と移行前検査3件に加え、固定旧ソース`3a49b64`と公開alpha.7/alpha.8を使う移行試験が成功した。TS6/7・宣言consumer、旧状態生成、停止・drain、原子的変換・古い計画の拒否・再適用、旧要求の読取り専用回復、通知の版と内容の照合、実際のWrangler export/import・固定旧コードでの復元を含む。

これはGitHubのLinux runner上のローカルworkerd/D1検証であり、本番Cloudflareや実DBへ適用した結果ではない。記録更新コミットについてもpush後の全CIを確認し、最終SHAと実行URLを完了報告に記載する。SDK版番号・npm配布物・本番環境は変更しない。


### 記録更新後のCIで見つかった検証基盤の接続寿命

記録更新`c003681`の[実行46237291753](https://github.com/yukiharada1228/koyuki/actions/runs/46237291753)では、移行試験の同期Wrangler subprocess群が終了した直後、既存Miniflare D1 proxyへの最初の照会が`UND_ERR_SOCKET: other side closed`で失敗した。TS6/7・CLIでの復元と移行はその前に成功しており、業務の期待値による失敗ではない。

検証WorkerをCLIフェーズ前にdisposeし、CLI終了後に同じ永続ストレージへ再接続するよう修正した。前後の全5テーブルを比較するため、保持・復元の検査は省略しない。業務書込みの再試行や、接続失敗を無視する処理は追加しない。これにより、同期subprocessをまたいで古いproxy接続を再利用する必要がなくなる。最終コミットの全CI成功は別途確認する。

修正後のローカル`npm run test:expenses:upgrade:package`は、TS6/7・宣言consumerを含む全5検証群に成功した。`node --check scripts/test-expense-upgrade-package.mjs`と`git diff --check`も成功した。変更は試験基盤と本記録に限定し、SDK・業務コードは変更していない。
