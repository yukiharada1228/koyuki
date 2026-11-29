# 失敗・保存・再送・中断の契約

## Resultと例外

成功は`ok(value)`、想定内の失敗は`err(error)`です。入力・業務・保存・再送のエラー型がUnionになります。想定外例外はrejectし、勝手に業務Resultへ変換しません。`fromThrowable`・`fromPromise`は明示した境界で例外をエラーへ写すための道具です。

`Guard`の拒否はExecutionDeniedとして、receipt照会を含む業務I/Oより先に停止します。公開型`ExecutionOptions`・`OperationExecutionOptions`・`OperationReport`・`ExecutionEvent`はオプション、結果、観測の契約です。実行時の通知と永続監査は別です。

## 保存・競合

業務失敗ならsaveを呼びません。保存失敗ならイベントを配送しません。保存成功後の通知失敗は、保存済み業務Resultを保持してpublicationsへ失敗を記録します。CASの比較、複数更新・receipt・outboxの原子性はRepositoryの責任です。KoyukiやEffectの導入だけでは得られません。

`createSyncTransaction(driver, observe?)`は同期のbegin/commit/rollback境界です。非同期関数・入れ子・複数DB向けではありません。`TransactionFailure`のphase/outcomeでnot-started・rolled-back・unknownを区別します。`inTransaction(host, work)`はホストの非同期境界へ委譲し、`TransactionHostFailure`で境界失敗を区別します。rollback失敗やコミット応答不明を「未処理」に変換しません。`auditRecord`は監査データを作るだけで永続保存しません。

## 再送

`withReplay(command, boundary)`は最初にlookupし、見つかれば計算と保存を再実行しません。`Execution`はcommitted/replayed、`Receipt`はmissing/found。`ReplayInputError`は要求を複製できない場合を表します。requestIdの一意性、入力一致、操作者と操作名との照合は永続アダプターに実装します。

保存が確定したか不明なときは、同じ入力・requestIdでreceipt照会します。`resolveAfter`は明示した業務/保存失敗後だけの回復です。異なる入力で同じrequestIdを再利用した場合は拒否します。同時要求でlookupが両方missingでも、DB側の原子性で一回だけ確定させます。`replayOperation`・`replayOperations`は再送結果をセッション状態へ適用するアダプターです。

## 中断・Scope

`app.execute(operation, input, { signal })`、`app.executeDetailed(operation, input, capture?, { signal })`で要求ごとに中断します。captureなしでは`executeDetailed(operation, input, undefined, { signal })`と渡します。要求Aの中断はBへ波及しません。ExecutionAbortedは業務エラーではありません。

保存前は保存を開始しません。保存中は、非協調的Repositoryの進行中I/Oそのものは止まりません。保存完了直後に中断した場合もコミット済みの可能性があるため、結果を受け取れないことを未処理と解釈しないでください。永続receiptから回復します。Scopeの解放失敗は隠しません。中断後に遅れて完了したI/Oから実行通知を漏らさない契約を試験しています。

## trace・capture・retry

executeDetailedは内部業務ルールのtraceと、明示した選択関数によるcaptureを返します。観測のために二回実行しません。機密値を投影前に全量保存する設定にしないでください。`CaptureFailure`は観測処理の失敗、`ObservationReport`は観測結果です。

`retryEffect(perform, policy)`は判断関数に従って再試行します。エラー型へRetryFailureが加わります。入力複製、試行回数、AbortSignalの契約は下の宣言を参照。書込を無条件にretryせず、receiptと冪等性がある境界だけへ適用してください。

## 実行による裏付け

`npm run test:effect:package`（共通契約・中断）、`npm run test:authoring:package`（三業務SQLite）、`npm run test:expenses:withdrawal:package`（公開alpha.8、workerd/D1）を参照。外部送信はat least onceで、受信側の永続重複排除が必要です。[保存のLearn](/learn/persistence)と[移行制約](/migration)へ進めます。

<!-- api:signatures -->
