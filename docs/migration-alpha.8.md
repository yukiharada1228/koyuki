# alpha.8への移行

2026-11-29。alpha.8をnpmのalphaタグで公開済み。この文書はalpha.7からalpha.8への変更と、経費サンプルの更新方針を定める。ライブラリの更新と、アプリケーションDBの更新は別の作業である。Koyukiが利用者のDBを自動移行することはない。

## ライブラリの変更

- JSX・Hooks・Context等のimportを`koyuki/experimental`から`koyuki`へ変更する。旧サブパスは削除し、互換aliasは用意しない。`koyuki/testing`は引き続きテスト専用。
- 推奨設定は`jsx: "react-jsx"`と`jsxImportSource: "koyuki"`。各ファイルの`@jsx h`と不要になった`h` importを外す。開発変換は`react-jsxdev`も利用できる。
- `useResources`をカスタムHookから使い、取得・保存・再送設定を再利用できる。`defineOperation`のfactory引数から安定した操作名を受け取れる。既存の業務上の意味を変えない操作は、import変更だけを理由に改名しない。
- `execute` / `executeDetailed`は、実行時に選んだ操作の成功・失敗型をUnionとして保つ。入力は全候補が受け取れる型にする。操作と入力の組を分岐で絞る必要がある場合もある。

```json
{ "compilerOptions": { "jsx": "react-jsx", "jsxImportSource": "koyuki" } }
```

通常の純粋関数・Result・WorkflowをEffect型へ書き換える必要はない。Hooksは構成時の依存取得であり、Reactの再描画・状態保持を提供するものではない。詳細は[組み立て方](react-authoring-ergonomics.md)。

## 経費サンプルの変更

これはKoyuki全体の保存形式ではなく、`examples/expenses-workers`の業務モデルの変更である。

| 対象 | alpha.7 | 新サンプル |
| --- | --- | --- |
| submitted | 承認ルートなし | `route`必須 |
| approved | `approvedBy`のみ | `approvedBy`と`approval`必須 |
| 上長承認後 | 常にapproved | 二段階ならmanager-approved |
| 申請・上長承認・差し戻し | expense.submit/approve/return.v1 | 各v2 |
| 経理承認 | なし | expense.finance-approve.v1 |
| イベント | expense.changed.v1 | expense.changed.v2 |

draft / returnedの既知フィールドは引き継げるが、新スキーマはstrictである。旧実装が保存した未知フィールドを黙って削除しない。サンプルのHTTPパスは変わらず、`/approve`の成功を最終承認と仮定しているクライアントは、返却状態を判定するよう変更する。

## 停止を伴う既存DBの移行

alpha.8公開後の作業ツリーに、経費サンプル用の明示的な停止・移行ツール、旧receiptの読取り専用回復API、v1/v2通知受信を追加した。公開済みalpha.8のSDK配布物・版番号を変更するものではない。

[移行・バックアップ・復元・切替の手順](expense-upgrade-runbook.md)を参照。最初は必ずコピーで実行する。未知フィールドを削除したり、高額な旧申請へ経理承認を遡及追加したり、既存receipt・イベント・inboxを書き換えたりしない。

この作業は無停止・暗黙の自動移行ではない。クラウド本番への適用・既存の実DBの変更は行わない。全件検証・原子的変換・旧書込み拒否・旧要求の回復・配送と復元の検証範囲は手順書へ記録する。
