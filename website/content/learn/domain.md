# 状態と純粋関数

状態ごとに必要な情報をUnionで表し、検証成功後の値を次の関数へ渡します。

## 検証してから申請状態へ進める

次はQuick Startのプレビューでも動く元ソースです。`DraftExpense`だけを入力として受け付け、成功時は`SubmittedExpense`を返します。業務関数をReactの外で呼び、同じ関数を操作ハンドラーから再利用できます。

<!-- example:playground-domain -->

金額が不正なら最初のルールで失敗し、`submit`は実行しません。元のオブジェクトを書き換えず、新しい申請済みの値を返します。これらは業務モデルと関数が定義するルールです。Koyukiはルールの接続と失敗の伝播を扱い、金額の条件を推測しません。

## Resultで成功と失敗を表す

<!-- example:positive-reference -->

`double.run(2)`は`ok(4)`、`double.run(0)`は`err('Invalid')`を返します。どちらも`Result`です。`result.ok`で絞り込んでから、成功時の`value`か失敗時の`error`を読みます。[Resultの読み取り例](/reference/result#使用例)も確認してください。

失敗すると後続のルールを実行しません。業務関数をReactのレンダー、HTTP、DBへ依存させません。純粋性そのものを型で自動証明する機能はありません。

## 結果とtraceを確認する

同じWorkflowを、必要な結果に応じて呼び出します。Reactのrootは必要ありません。

- 結果だけを使う：`run(input)`は成功値または業務エラーを表す`Result`を返します。
- 止まったルールも調べる：`inspect(input)`は`result`と`trace`を持つ評価結果を返します。

結果とtraceが必要なら、`inspect`を一回呼びます。先に`run`してからtraceを取り出す方法ではありません。両方呼ぶと業務関数を二回実行します。

この教材の申請ルールは純粋関数なので、`inspect`で状態を計算してもDBへ保存しません。ただし、`inspect`は関数を実際に実行します。任意のI/Oを無効化するDry Runではなく、その後の保存や認可を予約・保証するものでもありません。

[Workflowの観測例](/reference/workflow)では、普通のTypeScript関数から評価結果を返し、必要な観測値だけを選ぶ例を確認できます。

## I/Oを外へ置く

取得・保存はActionやProcessへ接続します。コンポーネントはそれらをハンドラーへ渡し、レンダー中に保存しません。[業務処理の実行](/reference/pipelines)を参照してください。

次は[部品・Context・Hooks](/learn/react)で、この業務関数をReactの構成へ接続します。
