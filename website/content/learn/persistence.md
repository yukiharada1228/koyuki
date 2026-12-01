# 保存・再送・通知

React stateはrootのメモリ状態です。業務の永続状態・認証・競合制御はRepositoryとDBが所有します。

## 同じ部品をD1へつなぐ

[経費の三操作](/learn/expense-workflow)の業務関数と`ExpenseService`コンポーネントをそのまま使います。`ExpenseService`の`repository` props、または開始用ヘルパー`startExpenseService`へ渡すRepositoryを、`MemoryExpenses`から`D1Expenses`へ差し替えます。D1Expensesはこの教材のadapterで、Koyukiの公開exportではありません。

契約は[ports.ts](/sources/expense-ports.ts)に分けています。D1のreceipt照会は非同期なので、lookupはResultまたはPromiseを返せます。Hookへawaitの接続処理を書き足す必要はありません。

## 状態とreceiptを一緒に保存する

要求のIDと内容を照合し、同じ要求には保存済みの応答を返します。同じIDで内容が異なる場合は拒否します。withReplayはlookupと実行を接続しますが、原子性はDBのtransactionとCASで実装します。

初回保存の成功は`{ kind: "committed", value }`、保存済みreceiptからの回復は`{ kind: "replayed", value }`です。業務値が同じでも、結果全体は同一ではありません。再送の検査では、業務値に加えて`kind`と保存回数を確認します。`runDetailed`で実行前にreceiptが見つかった場合は`attempt: null`となり、業務ルールを再実行したtraceは生成しません。

[D1 adapter](/sources/expense-d1-repository.ts)はreceiptのINSERTを一回だけ行います。SQL triggerがversionの一致を確認して状態を更新し、outboxも保存します。receiptやoutboxの制約が失敗すると、途中の状態更新もSQLite/D1が巻き戻します。Effectを採用しただけで、このDB契約が自動的に成立するわけではありません。

次は検証にも使うSQLの元ソースです。新規教材DB用であり、既存DBへ適用する移行手順ではありません。

<!-- example:expense-d1-schema -->

ロード時にもexpectedVersionを確認しますが、保存時のCASが競合に対する最終境界です。古いversionは想定内のConflictを返します。JSONからの復元はparseExpenseで検証し、不正な保存値を型アサーションでExpenseとして扱いません。

## 応答が分からないときは同じ要求を照会する

保存済みなのに応答だけが失われる場合があります。新しいrequestIdで書込みをやり直さず、元のrequestId・操作・操作者・内容でreceiptを照会します。照会できない場合はStorageUnavailableを返し、missingとは区別します。

| 状況 | 扱い |
| --- | --- |
| receiptが見つかった | その要求の保存済み応答を返す |
| 同じIDで内容が異なる | IdempotencyConflictで拒否する |
| receipt照会ができない | 未処理と決めつけず、書込みを開始しない |
| 保存の応答が不明 | receiptで解決し、見えなければ同じIDを保持して後から照会する |

## 通知はoutboxから配送する

業務状態・receipt・outboxを同時commitします。配送失敗で保存済みの業務成功を取り消しません。少なくとも一回の配送では、受信側がevent.idで重複を排除します。

通知IDの組み立ては、業務側の`ports.ts`にある`expenseEventId`へまとめています。メモリ保存・D1保存・保存済み通知の検証で同じ関数を使い、再送しても`要求ID:expense.changed.v1`の形式を保ちます。これは受信側の重複排除に使う安定したIDで、traceの表示名とは別です。既存IDの変更には保存済みoutboxと受信側の移行が必要です。

共通Hookは、成功した業務結果に`deliveryFailures`を添えて返します。Repositoryの`deliver`は、想定した通知・ackの失敗をこの配列として返す契約です。各業務操作へ同じ例外処理を書き足す必要はありません。[メモリadapter](/sources/expense-repository.ts)と[D1 adapter](/sources/expense-d1-repository.ts)でその境界を確認できます。

共通Hookは、adapterからrejectされた例外を通常の配送失敗や業務Resultへ変換しません。想定した失敗を配列にする処理はadapterが担います。その場合も保存を取り消したとは判断せず、元の要求IDと内容を保持してreceiptから回復します。新しいIDで同じ書込みを始めないようにします。

配送先が受信したあと、送信側のack保存だけが失敗することもあります。再配送で同じidが届いても、受信側が業務効果を二重適用しないようにします。この例にはleaseやexactly-onceの保証はありません。保留分の定期配送worker・スケジュールも別途必要です。

## ローカルD1で検証する

```sh
npm run test:workers
```

この検証は新しいディレクトリに独立したconsumerとローカルD1を作ります。公開importのTypeScript 6/7検査後、workerdの開発/本番モードで次を確認します。

- 同じ業務関数・React部品で申請・承認・取り下げを実行する。
- SQLのreceipt/outbox失敗で、状態・receipt・outboxがすべて巻き戻る。
- 別々のHTTP要求から承認と取り下げを競合させ、一方だけが保存される。
- 通知やackの失敗でも保存済み結果を保持し、同じevent.idで再配送する。
- コミット後の応答喪失をRepository境界で模擬し、実際にworkerdを停止・再起動して、D1のreceiptから書込みを再実行せず回復する。

応答喪失は実ネットワークの切断ではなく故障注入です。受信側の重複排除も、同じローカルD1内の別表で模擬しています。Cloudflare本番環境や外部HTTP受信先を検証した結果へは拡張しません。[Workersの設定と制約](/reference/workers)も確認してください。

## rootの寿命と業務の寿命

アンマウントで新規呼び出しを拒否します。開始済みのハンドラーは継続するので、HTTPサーバーが受付停止と要求の完了待ちを所有します。[予約サービス](/examples)で実DBと実HTTPを検証できます。
