# 6. receipt・outboxで障害へ備える

## 目的

メモリ教材から実DBの境界へ進む。保存・receipt・outboxを一つのSQL境界に置き、外部通知と切り離す。

この章は公開alpha.8でも使えるAPIです。SDKの条件付きchildren拡張に依存しません。断片は同じ[完成ソース](/sources/expense-lesson.tsx)から取り込みます。単独のコピー用プログラムではありません。

## 変更コード

完成例の`examples/expenses-workers/repository.ts`・`migrations/0001_expenses.sql`・`notifications/worker.ts`です。[SQL境界の実装](/sources/0001_expenses.sql)を確認してください。

<!-- source:examples/expenses-workers/migrations/0001_expenses.sql -->

保存失敗は配送停止。通知失敗は業務成功を保持しoutboxから再配送。同じrequestIdの入力一致と永続receiptを照合します。受信側inboxで重複排除し、exactly-once配送とは呼びません。EffectがDBの原子性を与えるわけではありません。

## 実行方法と期待結果

リポジトリのルートで実行します。検証runnerは別プロジェクトに公開importだけの例を配置し、TS6/7・宣言生成・負例・実行を検査します。

```sh
npm run test:expenses:withdrawal:package
```

公開alpha.8 consumerがD1のロールバック、通知失敗、再送、並行要求、再接続後回復を検証する。

出力の目印：`Withdrawal public types/declarations TS`。教材のstage番号は永続化段階だけ実DB試験へ分かれます。

[次へ](/learn/expenses/withdraw)
