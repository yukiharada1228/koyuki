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


## observeOperation(operation, source)

未公開の追加APIです。現在のnpm公開版1.0.0には含まれません。操作宣言のnameと、Action・Process・withReplayのrunDetailedを受け取り、一回の業務実行から相関イベントを発行します。業務の実行は既存のEffect基盤に任せ、別の実行ループを追加しません。

<!-- example:execution-trace-reference -->

`const observed = observeApproval(repository.save)`をHookのuseMemo等で構成し、`observed.subscribe(event => ...)`で購読します。返された関数を呼ぶと購読解除です。`await observed.run(input, { executionId })`は業務Result、`runDetailed`は元の詳細reportを返します。両方呼べば二回実行されます。

operationには同じ操作宣言オブジェクトを渡し、名前を再入力しません。上の最小例はJSXへ依存しないためnameだけのオブジェクトを使っています。executionIdは呼出し側が要求ごとに一意に用意します。再送時に同じreceiptを使っても、実行の試行を区別するならexecutionIdを変えます。これは永続requestIdではありません。

### 相関イベント

ExecutionEventはexecutionId・operation・spanId・任意のparentSpanId・step・phaseを持ちます。phaseはoperation/step/scope、kindはstarted/completedです。completedにはdurationMsとok/error/defect/abortedのstatusが付きます。expectedなResult失敗と例外は区別され、例外自体は元の呼出しへ伝わります。

内部の取得、ルール、選択した分岐、保存を実行中に通知します。開始イベントのatと所要時間はperformance.nowのミリ秒で、プロセス間の壁時計には使えません。親操作を関連付ける場合はparentSpanIdを明示します。IDはこの観測用のもので、OpenTelemetry形式のtrace/span IDや永続IDではありません。

イベントは名前・ID・時刻・状態だけを含み、入力・成功値・業務エラー・例外・Actorを含みません。step名やexecutionId自体に秘密情報を入れないでください。選択値が必要なら既存captureを使い、監査やテレメトリーへ入力全体を送らないようにします。

購読先のthrow/rejectは業務結果を変更せず、購読先の完了も業務実行から待ちません。配信完了・監査保存・永続配送は保証しません。async購読先が自分で開始したI/Oの停止も購読解除では保証しません。空または前後空白のある無効な名前/IDはTypeErrorで業務I/O前に拒否します。

### 観測範囲

Koyukiの詳細実行をそのまま渡すと内部の宣言まで観測できます。任意の関数やrunDetailedを包み直したopaqueな関数の内部は推測せず、操作全体だけを観測します。sync Workflowだけを観測する場合は従来のinspectを使います。

既存captureの引数・選択値・失敗契約は変更しません。この入口は値を収集しない相関イベント用で、captureの選択関数を新しく要求しません。

## Reactの購読と実行の寿命

観測対象はuseMemoで組み立てられます。React側で購読を管理し、最初のexecuteから記録が必要なら、useLayoutEffectで購読を開始し、返された購読解除関数をcleanupへ返します。renderAsyncはcommitを待ちますが、passiveなuseEffectの完了を実行の前提にはしません。ホスト側でexecuteより先に購読する構成でも構いません。

購読解除は開始済みの業務I/Oを止めません。`tests/react-execution-observation.test.ts`では実ReactのContext・Hook・操作登録を通し、描画時のI/O禁止、Actorをイベントへ含めないこと、unmount後に保存が完了しても解除済みの購読先へ通知しないことを確認しています。

## 正確な宣言

<!-- api:signatures -->
