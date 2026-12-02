# defineServerOperation

入力とハンドラーの戻り値を表す型付きの宣言を返します。`name`は空文字・空白だけ・前後に空白がある値をTypeErrorで拒否します。自動でtrimせず、有効な値はそのまま安定名として保持します。返された`operation.Component`と`app.execute(operation, input)`で同じ宣言オブジェクトを共有します。文字列を再入力するより、入力型・出力型と接続先を維持できます。同名の別宣言は同じ操作とは扱いません。

## 引数と戻り値

`name: string`は業務操作の安定名です。traceの表示文言とは分け、外部連携で使う場合は変更時の移行を設計します。`Input`は操作入力、`Output`はハンドラーが直接返す型です。非同期ハンドラーならOutputにPromiseを含めます。

戻り値は`ServerOperationDefinition<Input, Output>`で、`name`と`Component`を持ちます。`Component`の`onExecute`は`(input: Input) => Output`です。宣言オブジェクトは固定され、同名の別宣言を代わりにexecuteへ渡しても登録済みとは扱いません。

## 型を保ったまま共有する

alpha.13の修正では、宣言のInput・Outputを代入で変更することも拒否します。たとえば数値入力の宣言を`ServerOperationDefinition<unknown, number>`へ広げたり、unknownの出力をnumberへ狭めたりできません。同じ型の別名やReturnTypeによる利用は維持します。

宣言を共通の型へ無理に広げず、元の宣言をそのままexportしてください。異種の操作を扱う外部境界では、検証済み入力から個々の宣言を選びます。型アサーションで検査を外さないでください。この制約は型検査用で、永続名や実行時の操作identityをSymbolへ変更するものではありません。

## 使用例

[公開importで実行する例](/reference/react-server#実行できる例)では、`Parameters<typeof submit.run>[0]`から業務関数の入力を取り出し、`Omit<…, 'actor'>`でContextから供給する操作者だけを除きます。`ReturnType<typeof submit.run>`で業務結果も再利用し、入力フィールドを再定義せずにハンドラーとexecuteを接続しています。不正な入力の拒否も型検査します。

## エラーと注意点

不正なnameは宣言時にTypeErrorになります。重複登録はrootの構成時・呼び出し時に検出します。宣言を作るだけでは登録されず、業務I/Oも実行しません。入力の実行時検証・認可・永続化は業務側の境界で定義します。

## 正確な宣言

<!-- api:signatures -->
