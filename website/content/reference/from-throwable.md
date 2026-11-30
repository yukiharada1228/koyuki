# fromThrowable

同期関数がthrowした例外を、明示したエラー値へ変換する境界です。`koyuki/core`からimportします。

## 引数と戻り値

`perform: (...args: A) => O`と`failure: (cause: unknown) => E`を受け取り、同じ引数Aから`Result<O, E>`を返す関数を作ります。宣言だけではperformを実行せず、返された関数を呼ぶたびに実行します。正常な戻り値はok、同期のthrowはfailureで変換したerrになります。

## 使用例

JSONの構文エラーを変換し、値はunknownに保ちます。成功したJSONを業務モデルへ変換する検証は別途必要です。

<!-- example:from-throwable-reference -->

## 注意点

Promiseをawaitしません。非同期関数を包むとokの中にPromiseが入り、後のrejectは捕捉できません。非同期の外部境界には[fromPromise](/reference/result/fromPromise)を使ってください。

failure自身のthrowは呼び出し元へ伝わります。performがすでにResultを返す場合も、Resultを自動で平坦化しません。業務関数の接続には[Workflow](/reference/workflow)を使います。

## 正確な宣言

<!-- api:signatures -->
