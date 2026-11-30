# fromPromise

非同期の外部境界から、成功値または明示的なエラー値を返す関数を作ります。`koyuki/core`からimportします。

## 引数と戻り値

`perform: (...args: A) => PromiseLike<O>`と`failure: (cause: unknown) => E`を受け取り、`(...args: A) => Promise<Result<O, E>>`を返します。宣言だけでは実行しません。呼び出すとperformを実行し、resolveした値をokで返します。Promiseのrejectと、Promiseを返す前の同期throwをfailureで変換します。

## 使用例

予算の読み込み方法を引数で受け取ります。例では実際のDBやネットワークを指定しません。戻る関数のid入力・number成功値・BudgetUnavailableエラーが推論されます。

<!-- example:from-promise-reference -->

## 注意点

failure自身がthrowした場合は、返すPromiseがrejectします。Resultを返すperformを自動で平坦化しません。想定外の例外まで一律に業務失敗へ変換するかは、この境界を定義する側が判断します。

これはPromiseをResultへ適合させるAPIであり、並列数制御・再送・タイムアウト・transactionを追加しません。[取得・実行・保存](/reference/pipelines)と[永続再送の契約](/reference/contracts)を別に定義します。同期関数には[fromThrowable](/reference/result/fromThrowable)を使います。

戻る関数はPromiseを返すため、同期Ruleを受け取るWorkflow.thenへ直接は渡せません。ActionのloadやProcessのeffectなど、外側の取得境界で呼びます。

## 正確な宣言

<!-- api:signatures -->
