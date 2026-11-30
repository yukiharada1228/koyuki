# describeFlowとflowMermaid

`koyuki`からimportし、宣言した業務処理の接続を構成図のデータへ変換します。ルールの実行や業務仕様の推測を行うAPIではありません。

## describeFlow(target, trace?)

Workflow・Action・Processなどの宣言からFlowGraphを返します。nodesはステップ・分岐・合流、edgesは接続先とyes/noの分岐、unmatchedTraceは対応する名前が見つからない実行記録です。schemaはkoyuki.flow.v1、semanticsはdeclared-compositionです。構成図の作成だけでは業務関数やI/Oを呼びません。

任意の関数の中身や、呼び出し先の業務仕様を解析する機能ではありません。登録されていない処理はunknownです。任意のbindや差し替えで接続の同一性が分からなくなった場合も、既知であるかのように表示しません。

traceを渡すとstepの表示名で対応付けます。同名ステップが複数あればambiguousになり、実行した一つの経路と断定しません。診断名は永続receiptや操作の識別子とは分けて扱います。不正なtraceの形はTypeErrorです。

## flowMermaid(target, trace?)

同じ宣言からMermaidのflowchart TD文字列を作ります。文字列を返すだけで、HTMLへ描画したり外部サービスへ送信したりしません。描画やファイル保存は呼び出し元が行います。trace付きでは対応結果の色指定も含みます。


## 使用例

<!-- example:flow-reference -->

`describeSubmission()`はQuick Startと同じ宣言を参照します。graphはFlowGraph、mermaidは文字列です。ここではHTML描画や外部サービスへの送信を行いません。traceの表示と選択値の違いは[観測](/reference/contracts/observation)を確認してください。

## 正確な宣言

<!-- api:signatures -->
