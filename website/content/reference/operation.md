# Resource / Operation / Application

## defineResource(name, useLoad)

構成時にuseLoadで依存を取得し、要求入力からResultまたはPromiseのResultを返すloaderを作ります。依存付きResourceではneedsを明示します。依存順・要求内共有・失敗停止をKoyukiが扱います。

## defineOperation(name, factory)

factoryは安定名を含むOperationIdentityを受け取り、load、execute、save、必要ならemitsとreplayを返します。構成時のHookからRepository等を取得できます。名前の重複や不正な構成はI/O前に拒否します。

## 宣言の再利用

`operation.use()`は現在のProvider範囲で定義を組み立て直します。Reactの状態を保持するHookではありません。単なる共有設定は普通のカスタムHookで十分です。同じ名前の別宣言を同一Applicationへ登録すると構成時に拒否されます。traceの表示名と永続化の安定名を混同しないでください。

## Operation

operationという宣言オブジェクトを登録します。登録だけでは実行しません。Contextの範囲はJSXの親子関係で決まります。

## createApplication(tree)

execute(operation, input)で業務Resultを返します。executeDetailedはtrace・attempt等を含む詳細を返します。captureを指定する場合は第三引数で選択関数を渡します。中断は実行オプションのsignalで指定します。

## createApplicationTemplate(tree)

scope(provide)で要求ごとのProviderを供給し、独立したApplicationを構成します。同じ可変Actorを並行要求で共有しないでください。

## defineEvent・emit

defineEventは安定名とpayload型を宣言し、emitで計算結果からpayloadへの変換を接続します。送り先と永続化の意味は利用者が明示します。

## 保存と再送の型

Repositoryのreceipt照会は`Result<Receipt<Expense>, StorageError>`、再送対応のsaveは`Result<Execution<Expense>, StorageError>`を返します。両型は`koyuki`からimportします。[ReceiptとExecutionの契約](/reference/contracts#再送)にmissing/foundとcommitted/replayedの違いを説明しています。独自のbooleanで置き換えないでください。

## エラーと例外

業務失敗はResult、想定外の例外はreject、Guard拒否はExecutionDenied、中断はExecutionAbortedです。保存中の中断ではコミットが完了した可能性があり、永続receiptによる回復が必要です。

## 正確な宣言

以下は生成宣言の参照用抜粋です。単体の実行例ではありません。完成例はQuick Startと経費教材を参照してください。失敗・中断・保存の保証は[実行契約](/reference/contracts)へ。

<!-- api:signatures -->
