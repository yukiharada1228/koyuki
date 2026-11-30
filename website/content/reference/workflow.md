# workflow

同期の業務ルールを、成功値・業務エラーの型を保って合成します。`koyuki/core`からReactなしで利用できます。[Result](/reference/result)で成功・失敗を表し、取得・保存は外側の[業務実行](/reference/pipelines)で接続します。

## workflow・then・branch

workflow(name, rule)は同期の業務関数を型付きで合成します。thenは前の成功値を渡し、branchは条件に応じて宣言した経路を実行します。runはResultを、inspectは結果とtraceを返します。

| 呼び出し | 入力と結果 | 失敗した場合 |
| --- | --- | --- |
| workflow(name, rule) | ruleの引数から入力、Resultから成功値とエラーを推論 | 定義時は実行しない |
| then(name, rule) | 直前の成功値をruleへ渡す。エラー型はこれまでのUnion | errの後のruleは呼ばない |
| branch(name, predicate, { yes, no }) | 成功値でpredicateを評価し、選んだWorkflowへ同じ値を渡す | 選ばなかった経路は実行しない |
| run(input) | 同期的にResultを返す | 業務失敗はerr、想定外の例外はthrow |
| inspect(input, capture?) | 一度実行し、resultと実行した順のtraceを返す | 失敗したステップをerrorとして記録し、後続を止める |

thenへ渡す関数が前の成功値を受け取れない場合は型検査で拒否します。branchはTypeScriptのtype predicateを受け取るとyes/noの入力を絞り込めます。通常のbooleanでは同じ成功型を両方へ渡します。ステップ名は診断の表示名であり、receiptや永続イベントの識別子ではありません。

## inspectとcaptureを試す

次は[経費教材](/learn/expense-workflow)のapproveExpenseをそのまま使う観測関数です。新しい承認ルールや実行器は定義していません。captureにはステージ名と成功/失敗だけを選び、経費・操作者の内容を記録しないようにしています。

<!-- example:expense-inspection -->

`inspectApproval(input)`は教材の普通のTypeScript関数です。React rootもRepositoryも構築せず、入力の業務ルールを一度評価して、結果・trace・選んだ観測値を返します。検証用assertionは掲載関数へ混ぜず、[別の試験ソース](/sources/expense-verify-inspection.ts)から同じ関数を呼び、成功・失敗停止・入力不変性を検査します。

inspectは関数を実行します。先にrunを呼び、その結果へtraceを後付けするAPIではありません。結果とtraceが必要ならinspectを一回呼びます。この承認Workflowは純粋関数なのでDB保存は起きませんが、任意のTypeScript関数の純粋性までフレームワークが保証するわけではありません。

戻り値の基本型はEvaluation<成功型, エラー型>です。koyuki/coreとkoyukiからtype importでき、通常は関数の戻り値を明示しなくても推論されます。captureを渡すと、選択した型のobservationsも返ります。

captureのinputは各ステップ実行前、resultはResultが返った時に選択され、選択した値のsnapshotがobservationsへ入ります。全入力の自動監査ログではありません。外部I/Oの通知や実行中の観測は[保存・実行の契約](/reference/contracts)へ進んでください。

Workflow.inspectではcapture自身のthrowや、選択値をsnapshotにできない場合も例外になります。inputの選択で失敗すればそのルールの前、resultの選択で失敗すればそのルールの後です。captureは同期の選択関数にし、Promise・関数・外部I/Oを含めないでください。Process.runDetailed(input, capture)が観測失敗をobservationErrorsへ分ける契約とは異なります。defineActionのrunDetailedはcapture引数を公開していません。

## 型による分岐

この例は状態の分岐に絞っています。type predicateによりyesはDraft、noはSubmittedを受け取ります。金額の検証・DB保存・再送を備えた経費システムではありません。

<!-- example:workflow-branch-reference -->

## 関連API

独立した複数の検証は[combine・collect・collectEach・foldEach](/reference/validation)、単一の保存境界は[bindMutation](/reference/pipelines/bindMutation)を参照してください。

## 正確な宣言

<!-- api:signatures -->
