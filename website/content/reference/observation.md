# traceとcapture

実行結果と診断用データを分けます。`trace`は実行したルール名と成否、`capture`は利用者が明示的に選んだ値を記録します。どちらも認証や将来の保存成功を保証するものではありません。

## 観測する境界を選ぶ

純粋な[Workflowのinspect](/reference/workflow#inspectとcaptureを試す)は、その場でルールを実行してEvaluationを返します。取得・保存を含む[ProcessのrunDetailed](/reference/pipelines/process#runとrundetailed)は、その一回の業務実行を観測します。詳細を得るためにrunとrunDetailedを両方呼ぶと二回実行するので、必要な方を一度だけ呼びます。

withReplayの[ReplayReport](/reference/contracts/withReplay#rundetailedのreplayreport)は、最終結果と実際に試したcommandを分けます。receiptによる回復後も、attemptへ元の失敗を残します。

## 選択値と失敗の扱い

captureのinputとresultは同期の選択関数です。tokenや個人情報を含む入力全体を無条件に保存せず、必要な値だけを選びます。選択した値をsnapshotで分離し、診断から業務オブジェクトを書き換えないようにします。

Workflowの純粋なinspectでは、選択関数の例外は呼出し元へ伝わります。I/Oを伴うrunDetailedでは、選択やsnapshotの失敗をobservationErrorsへ記録し、すでに実行した業務結果を取り替えません。CaptureFailureにはstep・input/resultのphase・CaptureFailedが入ります。ObservationReportはobservationsとobservationErrorsを持ちます。

Processの通常のcaptureはeffect境界、throughの内部ルール、最後のcommit境界を観測します。最終Mutation内部のルールがtraceへ現れても、隠れた中間値すべてをcaptureへ展開するわけではありません。選択値の範囲を、traceのステップ数と同一視しません。

## 表示名と安定した識別子

step名は診断の表示名です。receiptの要求ID、業務操作の安定名、外部イベントIDと混同しません。構成図へtraceを対応させる場合、同名stepは曖昧であり、一つの経路へ勝手に決めません。[構成図](/reference/tooling#構成図)も参照してください。

## 正確な宣言

<!-- api:signatures -->
