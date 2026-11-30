# retryEffect

`koyuki`からimportします。明示的に安全と判定できる失敗に対して、回数を制限した再試行を構成します。永続receiptの再送とは用途が異なります。

## 引数と戻り値

### retryEffect(effect, policy)

policyは初回を含むmaxAttemptsと、業務エラーに対するdecideを持ちます。decideがretryを返すには、失敗した試行が未適用であるnot-applied、または同じ入力の反復が安全なidempotentのどちらかを明示します。これは呼び出し元の保証であり、エラー名からフレームワークが推測する値ではありません。

返された関数を(input, { signal? })で呼びます。各試行へattempt番号とsignalを渡し、入力snapshotを分離します。cloneできない入力はRetryInputNotCloneable、中断はRetryInterruptedとして返します。想定外の例外はrejectし、再試行しません。

実行中の非協調的I/Oはsignalで停止できません。この境界は開始済み試行の応答を待ち、確認できた成功を中断へ置き換えません。signalは待機と次の試行を止めます。無条件の書込み再試行に使わず、応答不明の場合は同じrequestIdのreceipt照会を優先してください。

React rootの終了と、業務処理の中断・完了待ちは別です。[Reactのライフサイクル](/reference/react-server/createServerRoot#renderasync-children-とunmountasync)と、[Processの観測](/reference/pipelines)も確認してください。


## 読み取りの再試行

次は、何度読んでも業務上の書込みを起こさない予算取得adapterを受け取る通常の関数です。一時的な`BudgetUnavailable`だけを最大三回まで試し、`Forbidden`は一回で止めます。`safety: 'idempotent'`はこの読み取りadapterの契約に基づく宣言であり、Koyukiが実装を解析して判定するものではありません。

<!-- example:retry-reference -->

`const read = retryBudgetRead(adapter)`で構成し、`await read(undefined)`で呼びます。入力のない読み取りなので引数は`undefined`です。構成しただけではadapterを呼びません。成功値は数値、業務エラーは`BudgetUnavailable | Forbidden`のまま推論され、中断や入力snapshotの失敗には`RetryFailure`が加わります。

この例のadapterはsignalを受け取らないため、実行中の読み取り自体を中断できません。`read(undefined, { signal })`は開始前や次の試行を止めるために使います。想定外のthrowは業務エラーへ変換せずrejectします。保存・送金・通知へこの例の冪等性宣言を流用せず、[receiptによる再送](/reference/contracts/withReplay)でコミット済みか確かめてください。

掲載関数と同じ元ソースを配布パッケージの公開importで検査し、三回目の回復・回数上限・認可拒否・例外・開始前の中断を確認します。

## 構成と判定のエラー

maxAttemptsは1以上の安全な整数です。不正なら構成時にRangeErrorを投げ、I/Oを始めません。再試行するdecideは、safetyと0〜2147483647の整数delayMsを返します。不正な判定はTypeErrorでrejectし、業務エラーへ変換しません。初回のattempt番号は1です。

## 正確な宣言

<!-- api:signatures -->
