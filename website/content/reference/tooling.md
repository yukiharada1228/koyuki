# 検証・Schema・テスト

入力の形、宣言した接続、業務の振る舞いは、それぞれ異なる検査です。何を確認したいかによって道具を選びます。

## APIを選ぶ

| 目的 | API・説明 | 検査の範囲 |
| --- | --- | --- |
| unknownの外部入力を検証する | [schemaParser](/reference/tooling/schemaParser) | Standard Schemaの出力型・issues。認証や業務権限は別の境界 |
| 宣言した接続を見る | [describeFlow・flowMermaid](/reference/tooling/describeFlow) | 構成図。業務ルールの実行や正しさの証明ではない |
| 状態とイベント列を参照モデルと比較する | [モデルによる試験](/reference/tooling/model-testing) | 定義した有限モデル、探索上限、seed付き試行と反例 |

## Schema

利用アプリが選んだschemaを[schemaParser](/reference/tooling/schemaParser)へ渡します。結果は同期schemaでもPromiseなので、取得境界でawaitします。形の検証と、操作者の認証・業務状態の認可を分けます。

## 構成図

[describeFlowとflowMermaid](/reference/tooling/describeFlow)は宣言から図を作り、業務I/Oを呼びません。任意の関数内部の意味は推測せず、同名traceの対応が曖昧な場合も一つの経路と断定しません。

## モデルによる試験

[exploreModelとsampleModel](/reference/tooling/model-testing)へ、テスト作成者が参照モデルを渡します。探索上限に達したlimitedと、サンプリングのsampledを、すべての業務仕様に対する成功と読み替えません。

型検査、純粋関数の単体試験、Reactの部品試験、実DBの保存/再送試験は役割が異なります。[経費教材](/learn/expense-workflow)と[保存・再送](/learn/persistence)も確認してください。
