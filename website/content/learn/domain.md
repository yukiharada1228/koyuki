# 状態と純粋関数

状態ごとに必要な情報を型へ持たせます。型が合うことと、業務仕様が正しいことは別々に確認します。

## 直和で状態を表す

```ts
type Expense =
  | { kind: 'submitted'; owner: string }
  | { kind: 'approved'; owner: string; approvedBy: string };
```

これは状態の説明用の断片です。実際の境界では検証付きのExpenseId・ActorIdを使います。

## 計算はI/Oから独立させる

workflowのルールは入力を変更せず、Resultで新しい値または業務エラーを返します。Applicationを構築せずにrunで試験できます。

## 型の検査と保存の検査

型は承認者の欠落やID混同を防げます。同時承認と取り下げの競合は、保存時のCASが解決します。[保存・再送・通知](/learn/persistence)へ進んでください。
