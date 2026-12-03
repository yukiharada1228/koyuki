# receiptの保持と操作定義の更新

Issue #4の運用契約です。`withReplay`はreceiptを作成・削除せず、Repositoryへ照会して保存済み結果を返します。`retryEffect`は別の入口で、安全性を明示した失敗だけを指定回数まで再試行します。

## 保持方針

現在のSQLite予約fixtureはreceiptを自動削除しません。DBが保持される間、同じ操作者・requestIdとfingerprintで応答を回復します。経費のMemoryExpensesはインスタンスの寿命内だけであり、プロセスを再起動すれば消えます。本番の永続再送を保証するadapterではありません。

本番adapterは、受け付ける再送期間と同じ期間以上receiptを保持し、期限外要求の扱いも決めます。receiptを消して古い要求をmissingとして扱うだけでは、CASに通る作成・送金等を再実行するおそれがあります。期限切れを新規要求へ戻さないため、失効した要求IDをtombstoneとして保持するか、検証可能な期限・世代を要求に含めて拒否する設計が必要です。保持期間・個人情報・バックアップ保持の値は業務側が定めます。Koyukiは固定日数を強制しません。

期限付き受け付け・削除・tombstoneは現在のサンプルに実装された機能ではありません。サンプルの具体的な契約は「自動削除しない」です。

## 定義version

経費例は操作の安定名（`expense.submit.v1`等）をfingerprintに含め、操作者・権限・承認上限・対象ID・期待versionも照合します。操作の業務上の意味が変わるときは、同じ名前の実装だけを差し替えず新しいversionの操作名を使います。

同じrequestIdのままv2へ変更してv1のreceiptを読むとIdempotencyConflictです。v1への再送はv1の照会経路を維持するか、旧要求として明示的に拒否します。v1の照会結果をv2の新規実行へ自動変換しません。既存receiptを移行する場合は、保存schema・fingerprint・以前の応答の意味を保つ移行が必要です。

## 障害と再試行

- 保存前に失敗した場合と、commitしたが応答を失った場合を分けます。結果不明では同じ要求を照会し、新しいrequestIdを作りません。
- `withReplay.resolveAfter`は指定したエラーで再照会するだけです。commandは二回目に実行しません。
- 同時にmissingを読んだ要求は両方commandへ到達し得ます。Repositoryの一意制約・CAS・状態とreceiptの原子的保存で保存回数を制約します。
- 認可失敗・業務エラー・version競合はretryの根拠になりません。`retryEffect.decide`でstopとし、transientでもnot-appliedまたはidempotentの根拠がなければ書込みを再試行しません。
- maxAttempts・delayMs・AbortSignalを明示できます。開始済みの非協調I/Oの応答は待ち、確認できた成功を中断へ置き換えません。

## 受け入れ根拠

| 条件 | 試験 |
| --- | --- |
| 再送・入力/操作/操作者/方針/version不一致 | `tests/expense-authoring.test.ts` |
| receipt照会失敗、応答不明後の照会、commandを二回実行しない | `tests/replay.test.ts`、`tests/replay-detail.test.ts` |
| 回数・待機・中断・予期しない例外の非retry | `tests/retry.test.ts` |
| 状態・receipt・履歴の原子的保存とOSプロセス競合 | `tests/transaction-business.test.ts` |
| 配布物＋実SQLiteの同時重複、入力不一致、receipt失敗rollback、DB再接続後の回復 | `node scripts/test-booking-alpha11-study.mjs` |

SQLite予約fixtureのoperationを含むfingerprintと、経費例の操作名・権限・方針を含むfingerprintは異なる業務定義です。外部通知のexactly-onceや受信側重複排除はreceiptだけでは保証しません。
