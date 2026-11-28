# Effectを唯一の実行基盤にする

> 現在の公開型境界とWorkers配布物の検証は[統合後の整理](effect-followup.md)を参照。以下は初回統合時の記録で、当時のsource-only型検査と区別します。

2026-11-28、未公開の作業ツリー。Effect 4.1.7をproduction dependencyとして採用した。通常の`createApplication`がEffectで動き、実行器の選択肢・独立adapter・旧既定実行経路はない。JSX/Context/Hooksと普通の業務関数を維持する。

## 構成と責務

```text
JSX / props / Provider / Hook
  → checked Operation / Resource / Workflow declarations
  → compile-operation（宣言解釈と業務向け投影）
  → Effect graph（flatMap / cached / Scope / interruption）
  → Repository（CAS・transaction・receipt・outbox）
```

| 機能 | Effectへ委譲する実装 | Koyukiに残す意味・検証 |
| --- | --- | --- |
| 同期・非同期の合成、失敗停止 | Effect.sync/promise/flatMap/gen、runSyncExit/runPromiseExit | 型付き宣言の隣接検査。純粋関数のResultを境界で変換。後続・保存禁止試験 |
| 業務失敗と例外 | error channelとCause/Exit | DTOとの境界。defectはCause.squashで元の例外としてthrow/reject。勝手に業務エラーへ変換しない |
| 並行実行・並列数 | Effect.forEach、Semaphore、Queue | 同じアプリの要求ごとの入力と操作者、明示された並列数。collectEffectsは開始済みI/Oを待ってdefectを返す |
| 中断 | requestごとのrunPromiseExit(signal)、uninterruptible(commit) | 保存開始後の不確実性、receiptでの回復、遅延I/Oからの通知抑制 |
| 取得・解放 | acquireRelease/scoped | 外部の取得/解放callback。非同期解放も待つ。解放defectを隠さない |
| 依存供給 | Effect.Context.Service/add/getOption | JSX Providerの包含と同期Hook評価。独自の値Map/別のLayerコンテナは持たない |
| Resource解決・共有 | Effect.cached/forEach | 名前・循環・型の構成時検査と必要データ宣言。cacheは要求ごとに作り、他要求と共有しない。取得は既存の失敗停止契約に従い逐次 |
| retry/timeout/schedule | retryEffectはEffect.retry/sleep。一般のtimeout/ScheduleはEffectの機能を利用する | maxAttempts、再実行してよい操作の分類。汎用timeout/schedulerの別APIは増設しない。業務書込へ自動retryしない |
| 実行状態・通知 | ProgramのRef/Semaphore/Queue、通知のPubSubとscoped subscriber fiber | 状態機械・revision・上限・公開callbackの意味。Effectの同期dispatcherをflushしてcallback APIの既存タイミングを保持する。独自schedulerアルゴリズムはない |
| trace | 各Workflow ruleとOperation/stageのEffect.withSpan/onExit | 業務名、選択値capture、公開ExecutionEventへの投影。互換のspan ID/親子ID/clockと診断失敗の隔離は残る。外部Promise-only詳細アダプターは明示的な観測能力を持てる |
| ログ・メトリクス | 汎用基盤はEffect。独自のログ/metric collectorは追加しない | 現行の業務traceと実行通知をログ/metrics exporterと同一視しない。今回OTel exporterは追加していない |
| イベント配送 | Effect Queue/whileLoop/forEach、操作は同じEffect基盤 | 安定名、明示的な送り先、循環・配送上限、保存後のみ配送、通知失敗でも保存結果を保持 |
| receipt/replay | 全入口で共有するreceipt-program（Effect graph） | 事前lookup、一度のcommand、分類された失敗だけ事後lookup。DB atomicity/CAS/outbox/監査はRepository契約 |

`Process`・`Command`・`Action`という既存API名は残るが、旧ランナーではない。Workflow/Resource/Action/Mutationの`toEffect`を直接合成する宣言のfacadeである。Processの再帰Promise実行・ResourceのPromise cache・手製retry loop・並列worker pool・ProgramのPromise tailは削除した。独立adapterのコードをcoreへ移した部分は「削減」と数えない。

HooksはReactの再描画Hookではなく、同期の宣言構成時にProvider値を取り出す。Effectの非同期依存取得をHookで暗黙に実行しない。操作者ごとのProvider scopeを明示し、要求中の値をグローバルな非同期状態へ入れない。

## 利用と移行

業務関数とWorkflowの書き方は変わらない。JSXで登録し、普通に実行する。

```tsx
const app = createApplication(
  <Expenses.Provider value={repository}>
    <Actor.Provider value={authenticatedActor}>
      <Operation operation={approval} />
    </Actor.Provider>
  </Expenses.Provider>
);
const controller = new AbortController();
const result = await app.execute(approval, input, { signal: controller.signal });
const report = await app.executeDetailed(approval, input, undefined, {
  signal: controller.signal,
});
```

これはAPI形の例。`approval`・Providerは各業務の宣言を参照する。実行可能な一式は`examples/authoring-quickstart`、経費は`src/experiments/react-business/expense.tsx`、配送は`src/shipping/application.tsx`。

- `effectEngine()`と`OperationEngine`と独立adapter importを削除する。`createApplication(tree, {engine: ...})`のengine指定は廃止。
- 取得/解放callbackが必要なら`{scope: {acquire: async () => release}}`を指定する。`release`は同期でもPromiseでもよい。Effect型を利用者の業務関数やHookへ要求しない。
- `execute(op,input,executionOptions)`、`executeDetailed(op,input,capture?,executionOptions?)`。captureと中断引数を推測して入れ替えない。型付きの拒否controlを配布物でも検証する。
- 旧低レベルAPIは同じEffect基盤へ接続する。外部のPromise-only host adapterを呼ぶ境界は残るが、旧Processランナーを呼ばない。
- npmから取得する公開alpha.6は従来の実装である。今回の変更は公開していない。開発tarballを別プロジェクトへ入れて試す。

## 中断・保存・解放

保存前の中断は保存を開始しない。RepositoryがAbortSignalを受け取らない場合、その既に始まったI/O自体は止まらない。結果の通知は要求終了時に閉じ、遅れて戻ったI/Oからlive通知を流さない。

保存はuninterruptibleにし、保存中の中断はそのI/O応答を待つ。保存完了直後を含め中断を報告する場合は`ExecutionAborted.commitMayHaveCompleted=true`。falseや単なる未処理として再実行してはならない。同じrequestIdと同じ入力でreceiptを問い合わせ、コミット済み結果を回復する。Scopeは終了時に解放し、解放の失敗はdefectとして見える。保存成功後の解放失敗も保存を取り消した意味にはならない。

GuardはScopeの取得やreceipt lookupより前に拒否する。DBコミット/receipt/outboxの一体性はEffectでは保証できず、実DBのtransactionが必要である。

## Resultの判断

最小のデータDTO `Result<A,E> = {ok:true,value:A}|{ok:false,error:E}`は維持する。これは実行ランタイムではない。

インストール済みEffect 4.1.7の`Result.succeed(1)`は独自prototypeを持ち、`success`をown propertyに持つ。JSONは`{_id:'Result',_tag:'Success',success:1}`。今回のDTOと、opaque/plain-data判定・snapshot・永続境界・参照同一性の契約が異なる。Effect Resultへ置き換えるとcodecとsnapshot規則を別途必要とし、今は単純にならない。

純粋関数はApplicationなしで呼べる。関数が返したDTOを各rule/I/Oの入口でEffectのerror channelへ一度変換し、内部はflatMapで合成する。操作全体をProcess→Promise→別ランナーで往復しない。外部へのrun/inspect/report境界でDTOへ戻し、同じ値/エラーなら既存DTOを保持する。外部Promise-only adapterや純粋Workflow.runを自分で業務関数として呼ぶ場合は、明示したAPI境界として変換が生じる。

## 検証と計測

最新の結果は作業記録`effect-unification-progress.md`。移行前のdirty treeは`artifacts/effect-unification-baseline-path.txt`が示すtarballに保存し、元の42契約試験を元の期待値のまま実行した。現在の契約試験は同じ業務期待値を通常設定とScope設定へ適用する。この二つを別実行器とは呼ばない。中断は新基盤固有の追加契約。

`effect-unification-inventory.json`は保存したdirty treeとの物理行差分。削除行には移動/書き直しも含む。engine-host→compile-operation、engine-contract→operation-contract、adapter→operation-runtimeの移動を別欄で示す。純粋なランタイム削減行数として合算しない。

`effect-unification-measurements.json`に旧既定実行器と新基盤を同一processで交互に計測した3 runsを保存する。30 samples、100 warmups、100 repetitions、記録無効のMemoryShipping、DB/ネットワークなし。構築/初回/warm/業務失敗/receipt再送を分け、module/process起動とデータresetを除外。初回は新Applicationの初回でありcold moduleではない。歴史的な`effect-shipping-measurements.json`を上書きしない。容量・遅延の増加も採用コストとして記録する。

## 今回の確定値

物理差分はframeworkと旧adapter sourceの合計で、**削除629行・追加753行（純増124行）**。移動を含むため「独自runtimeを629行純削減」とは言わない。汎用アルゴリズムは置換できたが、総行数削減や高速化は達成していない。

| 計測（µs） | 移行前・各runの中央値範囲 | 統合後・各runの中央値範囲 |
| --- | --- | --- |
| construct_us | 3.85〜4.01 | 4.50〜4.80 |
| success_first_us | 66.33〜75.56 | 108.31〜123.17 |
| success_warm_us | 36.37〜42.49 | 55.11〜63.18 |
| failure_warm_us | 20.73〜22.52 | 35.85〜39.03 |
| replay_warm_us | 8.25〜8.36 | 18.76〜19.99 |

ブラウザ配送bundle: raw 42731 → 105295 bytes、gzip 13724 → 34957 bytes。3 runsの全sample・p95・初回失敗/初回再送もJSONに保存。検査プロセス終了後に測定したが、このPCの他の負荷は制御していない。分散環境・DBありの性能評価ではない。

採用した構成はEffect単一基盤である。根拠は既存の業務契約を保ったまま独自の実行アルゴリズムを取り除けたこと。容量/メモリ業務での遅延とWorkers専用型の課題は実際の採用コストであり、改善済みとは扱わない。

## 制限

- ローカルworkerdでnodejs_compatなしの実行は成功。Workers専用型の検査はEffect自身のStorage/globalThis.crypto参照により未解決。DOM型の成功をWorkers専用型の成功と扱わない。skipLibCheckやanyを使わない。
- ブラウザbundleのVM実行とworkerd実行は確認するが、実Chrome UIやCloudflareへのデプロイは今回行わない。D1のtransactionをこのメモリ検証で証明しない。
- callback通知の互換投影、型検査・構成時検査、snapshot、永続化契約の独自コードは残る。「Koyukiの独自実装ゼロ」ではない。
- AI/テストによる開発体験評価であり、人間の初見評価・講演全内容の完全性・大規模組織での生産性を証明する作業ではない。

参照：[Effect v4公式ガイド](https://effect.website/docs/v4/getting-started)。実装契約はインストール済み`effect/dist/{Effect,Context,Scheduler,PubSub,Result}.d.ts`、`effect/dist/internal/effect.js`と各契約試験で確認した。
