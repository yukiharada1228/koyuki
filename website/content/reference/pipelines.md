# Action・Process・業務モデル

JSXを使う新規業務では[Operation](/reference/operation)を入口にします。以下も公開中であり非推奨にしていません。既存コードと統合するための別の宣言方法です。すべて同じEffect基盤で動き、利用者が実行器を選ぶ必要はありません。

## 取得・計算・保存

`bindMutation({ workflow, operation, save })`は純粋なWorkflowと非同期保存を結び、`runDetailed`でresult・trace・planを返します。`defineAction({ loadName, load, mutation })`は先に取得します。`defineCommand({ operation, loadName?, load, decide, save })`は同じload→判断→saveの定型を一つにまとめ、Actionとmutationを返します。取得失敗・業務失敗なら保存を呼びません。Mutationのplan/prepareは保存の実行と区別します。

`Action<I,O,E>`の`run(input)`は`Promise<Result<O,E>>`、`runDetailed`はtrace付きのActionReportです。load・decide・saveのエラーはUnionへ集約されます。例外はResultへ自動変換しません。接続先に合わない入力・成功型は型エラーになります。同期ルールにPromiseを混ぜないでください。

## 途中のI/OとProcess

`process<I>()`で開始し、`through(workflow)`で純粋計算、`effect(name, perform)`で非同期取得を合成します。effectの省略形は成功値で文脈を置き換えます。第三引数の新しいフィールド名またはprojection関数を使えば前段の情報を保持できます。既存フィールドと同名の追加は拒否されます。`commit(mutation)`で最後の計算・保存と接続してProcessActionを返します。独立取得は[Resource](/reference/operation)への事前取得も検討してください。

## 状態遷移の宣言

`step(name, rule)`はルールにtrace表示名を付けます。`transition`・`defineTransition`はvalidate→requireの列→evolveの型を接続します。`withInput(rule)`は元入力を`{ input, value }`に保持します。validateとrequireはTypeScriptの関数であり、永続化・認可・純粋性を自動証明しません。

`defineTarget({ operation, load, save }).on(transition)`で取得保存を共通化できます。元入力も保存に必要なら`defineRequestTarget`を使います。`defineUseCase`はload・transition・save・任意のreplayをまとめます。`defineUseCaseGroup`は業務名と要求を保存へ引き継ぐグループです。`business`は共通load/saveと操作ごとの関数列を宣言し、操作メソッドを型から生成します。これらを同時に導入する必要はありません。

## 独立した処理の集約

`collectEffects(perform, { concurrency })`は明示した並列数で独立したI/Oの結果を集約します。Workflowの逐次失敗停止と異なる用途です。部分成功と再実行の業務仕様はホストで決めてください。複数保存の原子性は保証しません。

## 利用例・正確な型

完全な公開import例は`examples/authoring-quickstart`（`npm run test:authoring:quickstart`）と、`examples/leave-http`（`npm run test:transition:package`）。以下は生成宣言の抜粋であり、内部補助型も参照するため単体のコピー用プログラムではありません。型検査には完成例を使ってください。

<!-- api:signatures -->
