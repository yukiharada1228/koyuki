# Program・Applicationの状態管理

永続DBの状態と、実行画面・セッションの状態は別物です。このAPIは後者をまとめます。Reactの再描画やuseStateを提供するものではありません。

## defineProgram

`defineProgram({ init, update, view })`は初期状態、メッセージによる状態遷移、表示用の投影を受け取ります。`next(state, ...commands)`は次状態と実行するコマンドの記述です。`effect(name, perform, message)`は非同期結果を次のメッセージへ変換するコマンドfactoryです。ProgramのCommand型は業務のdefineCommandとは役割が異なります。

`start()`で返されたセッションの`dispatch`でメッセージを送り、`snapshot()`でrevision・state・view、`subscribe`で更新、`trace()`で履歴を取得します。正確なメソッド・引数は下の生成宣言を参照してください。非同期コマンドの完了と次のメッセージ処理を直列化します。DBトランザクションではありません。

## defineApplication・operation・operations

`operation(command, reduce)`は業務結果をアプリ状態へ適用する更新関数と結びます。`operations(table, reduce)`は操作表をまとめます。`defineApplication({ initial, operations, view })`から実行中・失敗・成功を表すApplicationStateと表示値を導出します。操作名ごとの入力型がApplicationEventへ対応し、不正な入力を拒否します。

Resultの失敗と想定外例外は区別します。セッション向け例外情報はUnexpectedExceptionです。これを業務上の拒否と同一視しないでください。保存済み結果をクライアント状態へ反映しなかった場合もDBが巻き戻るわけではありません。

## 用途を選ぶ

JSXからの業務実行には`createApplication`を使います。`defineApplication`は状態とviewを含む低レベルAPIで、別の独自実行器ではありません。JSXのViewには[defineView](/reference/views)を使えます。完全例は`src/examples/tag-program.ts`と公開importで検証する`examples/authoring-quickstart`です。

<!-- api:signatures -->
