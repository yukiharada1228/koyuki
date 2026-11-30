# process

途中に複数の取得・外部処理がある業務を、Effect上の一つの実行へ組み立てます。`koyuki`からimportします。`process<Input>()`の開始時の成功値は入力自身で、宣言だけではI/Oを開始しません。

## 成功値を次へ渡す

`.through()`は同期のWorkflowを直接接続します。`.effect()`には`Promise<Result>`を返す関数か、runDetailedを持つ取得・実行宣言を渡します。Workflowをそのままeffectへ渡す形ではありません。effectへ渡すasync関数が必ずI/Oを行うか、throughの関数が本当に純粋かまで型が保証するわけではありません。

effect(name, perform)はperformの成功値で現在の値を置き換えます。元の入力を残す場合は、第三引数で明示します。

- 文字列のfieldを指定すると、成功値を新しいプロパティとして現在のデータレコードへ追加します。既存キーの上書きは型検査と実行時検査で拒否します。
- project(context, value)を指定すると、現在の値と成功値から次の入力を作れます。

performがerrを返せば後続のeffect・through・commitは実行しません。commitへ渡すmutationが純粋な最終判断と保存を所有します。複数のeffectを並べるだけでは、複数のDB更新が一つのtransactionになるわけではありません。先に成功したI/Oの取消しも自動では行いません。

## runとrunDetailed

run(input)は`Promise<Result>`、runDetailed(input, capture?)は同じ一回の実行のActionReportを返します。保存を含まない場合のplanはnullです。commit後はProcessActionになり、同じrun/runDetailedを使えます。想定外のthrow/rejectは呼び出し元へrejectし、業務Resultに変換しません。

captureはeffect境界、through内のルール、最後のcommit境界で選択した値だけを観測します。traceにはmutation内部の判断やsaveも含みますが、captureはcommit内部の値を自動では展開しません。traceとobservationsは同じ粒度の配列ではありません。選択関数のthrowやsnapshot失敗はobservationErrorsへ分け、保存済みの業務結果を失敗に変更しません。[同期Workflow.inspect](/reference/workflow#inspectとcaptureを試す)がcaptureの例外を投げる契約とは異なります。

## 使用例

申請候補を純粋関数で作り、予算を取得し、予算内であることを判断して一回保存します。途中のsubmitted値は計算結果であり、予算確認前にDBへ保存するものではありません。入力が不正なら予算の取得へ進みません。

<!-- example:process-reference -->

予算の判断は独立したTypeScript関数です。

<!-- example:submission-reference-domain -->

共通の[Ports](/reference/pipelines#掲載例の共通型)を使う検証用の例です。CAS・receipt・outbox・認可を備えた実DBアプリケーションは[経費教材](/learn/expense-workflow)を参照してください。

## 正確な宣言

<!-- api:signatures -->
