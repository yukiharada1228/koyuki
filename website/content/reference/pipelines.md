# 業務処理の実行

Reactはcommitされた操作ハンドラーを呼び、ここで紹介する宣言はそのハンドラーの中で取得・計算・保存を実行します。ReactのrenderやuseEffectを業務書込みのきっかけにせず、明示的な操作から実行します。これらは同じEffect基盤へ接続し、実行器を選ぶためのAPIではありません。

## どの入口を選ぶか

| 目的 | API | 宣言すること |
| --- | --- | --- |
| 同期の業務ルールを合成する | [Workflow](/reference/workflow) | 検証と状態遷移の順序 |
| 計算結果を一度保存する | [bindMutation](/reference/pipelines/bindMutation) | Workflow・保存関数・操作の安定名 |
| 取得してから計算・保存する | [defineAction](/reference/pipelines/defineAction) | loadとmutationの接続 |
| 途中に複数の取得がある | [process](/reference/pipelines/process) | I/Oと純粋な計算の接続、次の入力 |
| 複数操作の取得・保存を共通化する | [業務宣言](/reference/pipelines/declarations) | 遷移・要求・保存・再送の共通設定 |
| 明細の非同期処理を集約する | [collectEffects](/reference/pipelines/collectEffects) | 処理関数と並行数 |

[経費教材](/learn/expense-workflow)はbindMutationとdefineActionをカスタムHookで再利用します。通常の関数・props・Contextで十分な共通化に、別の宣言APIを必ず追加する必要はありません。

## 掲載例の共通型

APIごとの掲載例は同じ申請モデルとPortsを使います。run/runDetailedでの成功値・エラー型・一回保存を比較できる検証用の例で、永続DB・認証・CAS・receipt・outboxの実装ではありません。[保存の契約](/reference/contracts)と[実DBの経費教材](/learn/expense-workflow)を別に確認してください。

<!-- example:submission-reference-ports -->

Loaded・Change・Savedと、予算判断の純粋関数です。

<!-- example:submission-reference-domain -->

## 実行と観測

runとrunDetailedはどちらも業務を実行します。結果とtraceが必要ならrunDetailedを一回呼びます。planは診断用スナップショットで、保存済みの証明やtransactionではありません。観測の失敗の扱いは[Process](/reference/pipelines/process)と[Workflow](/reference/workflow)で異なります。
