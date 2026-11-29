# 経費APIの配布物検証（2026-11-29更新）

## 対象

[Hono＋Workers＋D1のサンプル](../examples/expenses-workers/README.md)。Effect唯一基盤への移行後、SDKの内部importなしで実際のHTTP・DB境界を構築できるかを検証する。Koyuki本体のAPI・実装は変更していない。

`npm run test:expenses:workers`は以下を再現する。

- 現行SDKをpackし、別プロジェクトへtarballをインストール。
- Hono 4.13.23、Valibot 1.5.0、Wrangler 4.169.0を固定。
- `wrangler types`でD1・通知サービス・認証秘密のbinding型を生成。
- TypeScript 7.0.2 / 6.0.3、ES2022 / Bundler、skipLibCheck=falseで検査。DOM・Node・Effect内部の宣言を読み込まないことも確認。
- 入力・成功・業務エラー・保存エラー・再送エラーの正確な推論を型比較し、ActorId→ExpenseIdの代入を拒否。宣言生成後のconsumerも型検査。
- browser targetでbundleし、外部importと`src/framework`のソース参照がないことを検査。
- Wrangler内のMiniflare/workerdでHTTPを処理し、D1 bindingを使用。Node互換は二つの無効化flagで明示的に無効。

## 実行検査

1. JWTなし・audience不一致・期限切れ、余分なactorフィールド、ID・型不正、JSON不正、4KiB超過を拒否。
2. 申請・承認・差し戻し・再申請。権限・理由・状態の拒否時に保存しない。
3. 同じrequestIdの再送はreceiptを返し、操作や入力が違う再利用は拒否。
4. 同時の同一要求はcommitted/replayedの二結果、経費更新は一回。承認と差し戻しは一方だけ成功。
5. 並行要求の操作者・対象を分離。
6. receiptのAFTER INSERTで失敗を注入し、それ以前の経費更新とoutboxもロールバック。配送なし。
7. 通知先503でも業務は成功しoutboxは未配送。再送後に通知を回復。
8. HTTP結果の破棄後、workerdを停止・再構築。同じ永続D1ストレージに再接続してreceiptを復元し、二重更新しない。
9. テスト専用entry pointで、Application外の純粋Workflow、内部ルールtrace、選択値capture、実行完了前の通知を検査。本番Workerに診断用endpointは含めない。

10. D1のreceipt INSERTが完了した直後に、typedデコレーターで成功応答を失わせる。アダプター内のreceipt照会でreplayedへ回復。書込み呼出し・実コミットは各一回、receipt/outboxも一件だけ。
11. 同じ注入位置からreceiptの照会も停止するとStorageUnavailable（503）。missing・成功へ変換しない。writeを繰り返さず、workerd再構築・D1再接続後の同一要求で回復する。
12. 実通知受信WorkerがD1へcommitした後、サービスbindingの検証用中継で応答を503へ差し替える。再起動後の実scheduled handlerで再配送し、受信側の通知レコードは増えない。
13. 未受信の同じイベントを5要求で並行送信。一件201・四件200で通知レコードは一件。変更した内容は409、JSONキーの順序だけなら200。
14. 通知停止中に23業務をcommitし、receipt/outboxを保持。実scheduled handlerでも停止中は保持し、復旧後は20件→3件で処理。通常の次回scheduleでは再配送しない。

最初の検査で、Honoのサイズ超過HTTPExceptionを共通onErrorが500へ変える問題を発見し、標準HTTPExceptionの応答を保持するよう修正した。再起動検査ではMiniflare 5の永続化オプション`resourcePersistencePath`を使う。旧`d1Persist`設定では保存先を保持できないため、インストール済みAPIの実装を確認して修正した。

手動手順の追加検証で、通知側マイグレーションが`notifications/.wrangler/state`、二Workerのdev起動がルート`.wrangler/state`を使い、通知先にテーブルがない問題を発見した。dev・両migration・seedに`--persist-to .wrangler/state`を明示した。回帰検査として公開tarballのプロジェクトからREADME通りのCLI migration/seedを実行し、二Workerを起動してHTTPのcommit/replayと通知完了まで確認する。終了時は検査で起動したプロセスグループだけを停止する。

## 最終結果

- `npm run check`：成功。
- `npm test`：1389件成功、失敗・skipなし。
- `npm run test:expenses:workers`：上記の実行検査（出力は13群に集約）、実Wrangler CLIでのmigration/seed/dev/HTTP、TS6/7の公開型・宣言生成・宣言consumer検査が成功。
- `git diff --check`：成功。
- GitHub CI：`d489f6b`で全8 job成功。[対象SHAとrun/job URL](releases/ci-validation-2026-11-29.md)。クラウドD1、実ブラウザ、外部通知サービスへの配送：未実施。

前回のログは`artifacts/expenses-workers-validation/`、今回の最終ログは`artifacts/expenses-alpha-validation/`、consumerプロジェクトへのパスは`artifacts/expenses-workers-package-latest.txt`に保存する。過去のEffect移行検証結果は上書きしない。

## 書き心地の評価

取得・保存・再送・emitはサンプル内`expenseOperation`で共有できた。三業務操作は安定名と純粋Workflowを一つずつ指定し、JSXでは同じ宣言オブジェクトを登録する。JSXの共通Provider範囲が認証済みActorとRepositoryをまとめる。新しいWriter/OperationGroup APIは追加しなかった。

残る注釈はRepositoryの契約、Hook返却関数のChange/Request/イベント列、共有ヘルパーのWorkflow型。これらを隠すためにanyや型アサーションを導入していない。再送結果は過去の状態も返せるため、成功値はExpense全体のUnionを維持する。人間の初見利用評価は実施していない。

## 限界

- ローカルの実workerd/D1 bindingであり、Cloudflare上のD1をデプロイして試した結果ではない。
- HTTP応答の破棄とD1呼出し完了後の応答消失を別に検査する。後者はテスト専用fixtureであり、クラウドDBの通信障害やリージョン障害を実際に起こしたものではない。
- 通知はat least once。並行drainで同じeventを複数回受信するケースを観測した。exactly once、順序、lease、dead letter、認証基盤、receipt保持運用は別途必要。
- 通知は実際の別Worker＋D1へサービスbindingで送る。停止・応答消失はテスト用中継で注入する。scheduled handlerをMiniflareのgetWorker().scheduledで直接実行するが、壁時計のcron待機やクラウド上のcron運用は試していない。実メール等は送らない。
- npm公開・デプロイ、バージョン変更は行っていない。後続作業でGitHubへpushし、UbuntuのCIを確認した。初回のartifacts不在の失敗と修正結果はCI記録を参照。

参考：[D1の原子性](https://developers.cloudflare.com/d1/worker-api/d1-database/)、[SQL対応](https://developers.cloudflare.com/d1/sql-api/sql-statements/)、[Workers型生成](https://developers.cloudflare.com/workers/languages/typescript/)、[Hono JWT](https://hono.dev/docs/helpers/jwt)。

## 公開候補の整理

[次alphaのリリースノート案](releases/next-alpha-expense-recovery.md)。Koyuki本体の新しいAPIは追加しない。受信Workerはworkers_devを無効にしたprivate service binding向けで、公開HTTP endpointの認証を提供しない。

検証中、固定したworkerdが2026-11-29を未来の日付として拒否したため、二Workerとも互換日付2026-11-28を使用した。将来日付を無視するflagは加えていない。

前回からの追加修正は、receipt照会例外のStorageUnavailable化と、受信側の永続的な重複排除。既存経費APIの未コミット変更を含めてローカルコミットする。10件の既存生成物は保持してコミットしない。
