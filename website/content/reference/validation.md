# 検証と明細の集約

固定の項目や明細の業務検証をまとめます。これらの四関数は`koyuki`からimportします。`koyuki/core`の公開exportには含まれません。

## combineとcollect

| API | 入力 | 成功 | 失敗 |
| --- | --- | --- | --- |
| combine(results) | 評価済みResultの配列・tuple | 同じ順序のreadonly tuple。位置ごとに型を保つ | 最初のerrをそのまま返す |
| collect(fields) | 評価済みResultを持つレコード | 同じキーを持つreadonlyレコード | fieldとerrorを持つreadonly配列ですべて返す |

どちらも呼ぶ前に検証関数は評価済みです。combineが最初のerrを返しても、配列を作るときに実行した処理を取り消すことはできません。後続関数を呼ばず止めたい場合は[Workflow.then](/reference/workflow#workflow-then-branch)を使います。

collectの入力はplain recordで、文字列のdata propertyだけを扱います。Symbolやgetterを含む入力はTypeErrorです。入力テーブルの検査でgetterを実行しません。業務エラーを表すResultと構成上の不正入力による例外は別です。

## collectEachとfoldEach

`collectEach(rule)`はreadonly配列を受け取る同期Ruleを返します。入力順に全件検証し、失敗を0始まりのindexとerrorで集約します。すべて成功すれば同じ順序のreadonly配列を返します。並列I/Oを実行するAPIではありません。

`foldEach(initial, reduce)`も同期Ruleを返します。呼び出しごとにinitialを一度実行し、reduceへ状態・要素・indexを順に渡します。最初のerrで残りを止め、成功すれば最後の状態を返します。初期状態やreduceの純粋性・所有権は業務側の責務です。

## 使用例

項目検証では最初の失敗と全項目の失敗を使い分け、明細検証ではすべての不正位置を返します。全明細が正しければ合計を計算します。検証に失敗した明細を、部分的な合計として保存する例ではありません。

<!-- example:validation-reference -->

このファイルがimportするvalidateAmountは[Resultの例](/reference/result#使用例)です。検証済み値の型を次のRuleへつなぎます。集約関数はthrowを業務Resultへ変換せず、配列内のオブジェクトを自動でdeep freezeするものでもありません。

## 正確な宣言

<!-- api:signatures -->
