# bindMutation

`koyuki`からimportし、workflow・operation・saveを渡します。workflowの成功値をsaveへ渡します。saveはPromise<Result<保存結果, 保存エラー>>を返し、その保存結果が呼び出しの成功値です。業務エラーでは保存せず、通常の一回の実行ではsaveを一度だけ呼びます。

operationは保存境界の安定名で、planとtraceに使います。永続receiptや外部イベントの識別子との対応はアプリケーション側で定義してください。この文字列だけで冪等性が成立するわけではありません。

prepare(input)はWorkflowを実行してEvaluationを返し、saveは呼びません。DBからの取得・将来の保存成功・競合しないことを保証するAPIではありません。prepareの後にrunを呼べば業務ルールも再評価します。CAS・receipt・outboxは[保存・再送の契約](/reference/contracts)を確認してください。

業務ルールは`koyuki/core`、ユースケースの構築は`koyuki`、Reactによる構成は`koyuki/react-server`から読み込みます。最初の二つはReactランタイムを読み込みません。Repositoryの契約を業務側に置き、DB実装は組み立て時に渡します。予約サンプルの`ports.ts`と`cancellation.ts`がこの境界を示します。

## 戻り値と使用例

Mutationを返します。run(input)はPromise<Result<保存結果, 業務エラー | 保存エラー>>、runDetailed(input)は同じ一回の実行のresult・trace・planを返します。runとrunDetailedを両方呼ぶと二回実行します。stepsは接続したWorkflowの診断ステップ名です。

<!-- example:mutation-reference -->

この例の純粋なsubmitは[Quick Startの業務関数](/reference/react-server#実行できる例)、Change/Savedは[共通型](/reference/pipelines#掲載例の共通型)です。取得が必要なら[defineAction](/reference/pipelines/defineAction)へ渡します。通知は保存結果を確認してから別の境界で扱います。

## 正確な宣言

<!-- api:signatures -->
