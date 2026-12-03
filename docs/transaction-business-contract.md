# 状態更新と履歴保存の受け入れ検証

Issue #1のトランザクション契約を、既存の共通境界と実SQLiteで検証します。新しいTarget用ランナーやDB自動検出は追加しません。

## 保証する境界

`createSyncTransaction`へ同じ接続のbegin/commit/rollbackを渡し、Repositoryの保存処理内で状態と履歴を更新します。`inTransaction`は非同期callback型ホスト向けの境界です。Reactのcommit、Effectの成功、複数の独立したsave呼出しをDB transactionと同一視しません。

| 条件 | 根拠 |
| --- | --- |
| タグ・経費で業務関数を変更しない | `tests/transaction-business.test.ts`。既存createTagEventとvalidateSubmission/submitをそのまま実行 |
| 状態更新後の履歴書込み失敗をrollback | SQLite triggerで監査INSERTを失敗させ、タグ・group version・receipt・監査が増えないこと、経費の保存JSONが変更前と同じことを確認 |
| 成功時の履歴と状態の同時保存 | 同じ試験でtrigger除去後に状態と履歴が一回だけ確定 |
| 別接続・別プロセスの競合 | 同じgroup snapshotを取得した二つのOSプロセスをIPC barrierから開始。一方だけ成功し、タグ・receipt・監査が各一行、group versionが1になることを確認 |
| ネスト、Result失敗、例外、commit失敗 | `tests/transaction.test.ts`。commit失敗はrollbackを呼べてもoutcome: unknownとして境界を隔離 |
| 非同期hostの失敗・再入・遅延callback | `tests/async-transaction.test.ts`。hostが仕事を二回実行することや失敗を成功へ変更することを拒否 |

タグは既存`SqliteTagRepository`を使います。経費は既存の純粋な判断結果を受け取る小さな保存関数を試験内に置き、CAS更新と共通`SqliteAudit`を同じtransactionへ接続します。これは汎用のSQLite経費アダプターを公開するものでも、全経費サンプルをSQLiteへ移行するものでもありません。

## 再現

```sh
npx tsx --test tests/transaction-business.test.ts tests/transaction.test.ts tests/async-transaction.test.ts
npm run check
npm test
```

すべてローカルの一時DBを使い、既存の実DBには接続しません。OSプロセスの開始とsnapshot取得をbarrierで揃え、単なる逐次呼出しをプロセス競合の証拠にしません。

## 限界

原子性・排他性はDBと接続実装の契約です。同じDB内でも別接続へ書いた処理は自動で一緒にrollbackされません。外部通知、別DB、分散transactionは対象外です。SQLiteでの成功からPostgreSQL/D1や本番環境での成功を推定しません。結果不明の書込みは新しい要求として再試行せず、receiptで確認します。監査メタデータの共通化と保持・改ざん対策は#5で別に扱います。
