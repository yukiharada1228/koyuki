# withReplay

`koyuki`からimportし、操作とreceipt照会を接続します。

withReplayは実行前にreceiptを調べ、必要な場合だけ操作を実行します。保存はcommittedとreplayedを区別します。resolveAfterで明示したエラーのみ保存済み応答を再確認します。予期しない例外を自動再試行しません。

## withReplay(command, { lookup, resolveAfter })

`command`は`run(input)`で`Promise<Result<Execution<成功値>, 業務エラー>>`を返す宣言です。`Execution`は、新しく保存した`committed`と、別の要求が先に保存した応答を使う`replayed`を区別します。`lookup`は同じ入力を受け取り、`Result<Receipt<成功値>, 照会エラー>`またはそのPromiseを返します。

処理は次の順で進みます。

1. 入力のsnapshotを作ります。取得できなければReplayInputNotCloneableを返し、照会も業務処理も始めません。
2. lookupでreceiptを照会します。foundなら保存済み応答を返し、missingならcommandを一度実行します。照会エラーをmissingとして扱いません。
3. commandの成功はそのまま返します。業務エラーではresolveAfter(error)を呼び、trueの場合だけreceiptをもう一度照会します。
4. 再照会でfoundなら保存済み応答、missingなら元の業務エラー、照会エラーならその照会エラーを返します。commandの二回目の実行はありません。

commandやlookup、resolveAfterがthrow/rejectした場合は呼び出しもrejectします。業務エラーへ勝手に変換したり、例外を根拠に保存をやり直したりしません。

### 保存境界を接続する例

次はRepositoryへ渡す境界の最小例です。`commit`は業務状態とreceiptを原子的に保存し、新規保存か、同時要求が先に保存した応答かを区別します。`lookup`はrequestIdだけでなく操作・操作者・入力の一致も検証します。この例は接続方法を示すもので、DBの実装ではありません。

<!-- example:replay-reference -->

最初の呼出しでreceiptがなければ`commit`を一度呼びます。同じ要求の再送でreceiptがあれば`commit`を呼びません。`CommitUnknown`の後はreceiptを再照会し、保存済みなら`replayed`として回復します。照会でも見つからなければ元のエラーを返し、コマンドを再実行しません。照会失敗も未保存とは扱いません。

実際のDB境界は[経費の保存教材](/learn/persistence)を参照してください。入力検証・認可・CAS・receiptの原子的保存はRepositoryと組み立て側が保証する必要があります。

### receiptの保持と操作の版

receiptの保持期間はRepositoryが決めます。現在のSQLite予約例は自動削除せず、メモリ例はインスタンスの寿命内だけ保持します。期限付きにする場合、削除後の古い要求を新規実行へ戻さないための期限検証や失効IDの記録も必要です。単にreceiptを削除すると再実行できる場合があります。

経費例は`expense.submit.v1`のような操作名をfingerprintに含めます。業務上の意味を変える場合は操作の版を変え、旧要求の照会経路を保持するか明示的に拒否します。同じrequestIdで操作の版・操作者・方針・入力が変わった要求を、保存済み応答や新規要求として受け入れません。Koyuki自身がこれらの値を自動照合するわけではなく、lookupと保存adapterの契約です。

### runDetailedのReplayReport

run(input)は結果のResultだけ、runDetailed(input)はresult・trace・attemptを返します。

- resultは最終結果です。エラー型には業務エラー、照会エラー、ReplayInputErrorを含みます。
- traceはsnapshot・receipt照会・command・再照会判断を記録するReplayTraceです。Workflowのstep/status形式とは異なります。
- attemptはcommandを実行しなければnullです。実行した場合はそのresult・内部trace・planを保持します。commandが詳細観測を提供しなければ、内部traceはnullです。

再照会で最終結果がreplayedへ変わっても、attemptには元の失敗した実行を残します。最終結果だけで「保存を試していない」と判断せず、業務結果と実行経緯を分けて扱います。

### 内部ルールの選択値（alpha.11以降）

公開alpha.10にはこのcapture引数はありません。alpha.11以降では`runDetailed(input, capture)`で、実際に評価した段階の`observations`と`observationErrors`を取得できます。

```ts
const report = await replay.runDetailed(input, {
  includeNested: true,
  input: (_value, step) => step,
  result: result => result.ok ? 'ok' : 'error',
});
```

`includeNested: true`は対応するKoyukiのAction・Process内へcaptureを伝播します。任意の関数内部を解析するものではありません。指定しなければ従来の不透明な境界を保ちます。

receiptが見つかった再送では`attempt`はnullで、snapshot・照会だけを観測します。未実行の内部ルールの選択値を作りません。保存後の応答不明から回復した場合は、失敗したattemptと最終結果を分けて保持します。選択関数は同期で値を返してください。選択失敗は`observationErrors`へ記録し、コミット結果を変えません。`includeNested`の読み取りで例外が発生した場合も、`capture.configuration`の入力観測エラーとして記録し、内部伝播を無効にして業務実行を続けます。

### Repositoryが決める識別と原子性

withReplayはrequestIdの項目名・保存先・内容のfingerprintを自動推測しません。Repositoryは安定したrequestIdをキーに、操作・操作者・入力の対応を検証します。同じIDで内容が違う場合は、別要求として実行せず不一致を返します。

同時に二つの要求がmissingを読んだ場合、両方がcommandへ進む可能性があります。一回だけの業務更新を成立させるのはDBのCAS・一意制約・状態とreceiptの原子的保存です。インメモリのPromise共有だけでは、別プロセスや再起動後の冪等性を保証できません。

認可をreceipt照会より前に行う必要がある場合は、その境界を外側で構成してください。withReplay単体は操作者の本人性や業務上の権限を判定しません。


## 正確な宣言

<!-- api:signatures -->
