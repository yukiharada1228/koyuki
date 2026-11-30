# defineAction

取得と、業務判断・保存を持つmutationを接続します。`koyuki`からimportし、loadName・load・mutationを渡します。返り値はActionで、宣言時には業務I/Oを呼びません。

## 引数と戻り値

loadは入力を一つ受け取り、Promise<Result<取得値, 取得エラー>>を返す関数です。既存のrunDetailedを持つ取得宣言も渡せます。mutationはその取得値を受け取れる必要があり、受け取れない接続は型検査で拒否します。

loadNameはtraceの表示名です。取得に失敗すればmutationを呼びません。取得が成功するとmutationを一度実行し、取得エラーとmutationエラーのUnionを返します。関数のthrowやPromiseのrejectは業務Resultに変換せず、呼び出しのPromiseをrejectします。

## runとrunDetailed

| 呼び出し | 戻り値 | 実行 |
| --- | --- | --- |
| run(input) | `Promise<Result<成功型, エラー型>>` | 取得から保存までを実行する |
| runDetailed(input) | `Promise<ActionReport<成功型, エラー型>>` | 同じ実行にresult・trace・planを付ける |

runDetailedを呼ぶ前にrunを呼ぶ必要はありません。両方を呼ぶと二つの実行になります。ActionReportのplanは診断用のスナップショットであり、保存済みの証明・再実行の権限・transactionではありません。保存を含まないProcessではplanはnullです。

defineActionのrunDetailedはcapture引数を公開していません。選択値の観測が必要なら[Process](/reference/pipelines/process)を使います。

## 使用例

次は既存の申請Workflowと保存adapterを接続します。宣言時には取得・保存を呼ばず、runまたはrunDetailedで実行します。inlineのasync loaderも成功値・業務エラーから推論できます。[経費教材](/learn/expense-workflow)は型パラメーターを持つカスタムHookから同じ接続を再利用しています。

<!-- example:action-reference -->

共通の[Portsと業務型](/reference/pipelines#掲載例の共通型)を使います。mutationの定義は[bindMutation](/reference/pipelines/bindMutation)へ進んでください。ハンドラーからrunDetailedを一度呼び、Reactのrenderで書込みを行わない構成です。

## 正確な宣言

<!-- api:signatures -->
