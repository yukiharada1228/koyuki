# Effect実行器の採用評価：要求単位の中断と共通契約

**現行の公開アダプター構成と判断は[独立アダプター評価](effect-adapter-evaluation.md)を参照。以下は要求単位の中断を導入した時点の記録。**

2026-11-28の開発作業ツリーを対象とする。結論は**継続検証**。既定実行器の切替、npm公開、pushは行わない。Effectを採用したこと自体を成功条件とせず、利用者の型と業務の契約を保持できた範囲、保守コードの削減がまだ実証できない点を分ける。

## 実装した公開API

```tsx
const controller = new AbortController();
await app.execute(approval, input, { signal: controller.signal });

// 第3引数は引き続きcapture。中断オプションは第4引数。
await app.executeDetailed(approval, input, undefined, { signal: controller.signal });
await app.executeDetailed(approval, input, {
  input: (_value, step) => ({ step }),
  result: result => result.ok,
}, { signal: controller.signal });
```

`OperationExecutionOptions`、`ExecutionAborted`、`CancellationUnsupported`は`koyuki/experimental`の公開入口から利用できる開発版の追加。Effect実行器自体はまだソースの実験領域にあり、npm公開版alpha.6にはこのAPI追加はない。

`executeDetailed(op, input, { signal })`は型エラーにする。captureとoptionsをキーの有無で判別する実装や、曖昧なoverloadは導入しない。既存のcaptureなし・ありの呼び出しと、入力・成功・業務エラー・選択値の推論を維持した。中断は業務ResultのエラーUnionを広げず、Promiseのrejectで表す。

signalは呼び出しの開始時に捕捉し、その要求のハンドラーだけへ渡す。Contextやengineの共有フィールドへ保存しない。Guardと詳細記録のラッパーも要求のオプションを引き継ぐ。engine設定のsignalは削除した。

## 中断と保存の境界

| 時点 | 呼出しの結果と保証 |
| --- | --- |
| 開始前にsignalが中断済み | `ExecutionAborted`、`commitMayHaveCompleted: false`。Scope取得・業務I/Oを始めない |
| 保存前の取得待ち等 | 後続の計算・保存を開始せず、Scopeの解放を待って`ExecutionAborted(false)` |
| 保存が開始した後 | 保存stageは中断しない。アダプターの返答まで待つ。呼出しが中断された場合は`ExecutionAborted(true)`。receiptで成否を回収する |
| アダプターが保存を完了した直後、業務応答確定前 | 上と同じ。保存済みでも呼出し側はまだ確認できないため、保守的に`commitMayHaveCompleted: true` |
| 業務結果が実行器から返り、completed通知を発行した後 | signalの中断で結果を取り消さない。イベント配送のために、保存済み業務をもう一度実行しない |

`commitMayHaveCompleted: true`は「成功した」の保証ではなく、保存開始後なので未処理と断定できないという意味。非再送操作には永続receiptがないため、ホスト自身の照合手段が必要。保存stageが永久に応答しなければ、中断による強制終了も行わない。この性質を隠すtimeoutや強制リトライは追加しない。

RepositoryのI/Oへsignalを注入するポートは今回追加していない。非協調的なPromise自体は中断後も動き得る。Effectは後続の業務計算・保存を停止する。opaqueなloader内部の処理やResourceグラフのスケジューリング自体をEffectへ移したわけではない。Resourceの遅い完了が終了済み実行のtrace・captureを変更しないよう診断を閉じる。

この検査で、Resourceの完了通知が中断後に追加される不具合を実際に再現し、修正した。単純なload関数だけでは見つからず、共通のResource取得経路に試験を変更して検出したもの。

Scopeの解放処理が失敗した場合は、signalが中断済みでもその不具合を`ExecutionAborted`へ変換しない。Effectの終了原因を検査し、中断のみの場合とdefectを区別する。想定外の例外は元の不具合としてrejectし、業務Resultに丸めない。

既定実行器はこの中断機能を実装していない。signalを渡した場合はI/O前に`CancellationUnsupported`で拒否する。signalなしの共通契約と、Effect固有の中断保証を分けて検査する。中断時の実行通知・spanには`aborted`を追加した。既存の通知を網羅的に扱う利用者は、この追加状態に対応する必要がある。開始前に拒否した要求はqueued/started通知も発行しない。

## 共通契約試験

`src/effect-engine.test.tsx`の10シナリオを両実行器で実行する（計20テスト）。同じ宣言、同じRepository、同じ期待値を用い、実行器の選択以外で期待を分岐しない。

| 要求 | 共通試験の具体的な検査 |
| --- | --- |
| 正常終了・一回の保存 | committed、SQLiteの状態とversion、保存呼出し回数 |
| 業務失敗の停止 | 後続ルール・保存が0回、エラーが同一 |
| 想定外の例外 | loadとルールの例外が元のErrorとしてreject、保存0回 |
| 保存失敗と配送 | 業務失敗時に通知0回。通知失敗時にはcommittedと保存状態を保持 |
| trace・capture・通知 | 内部ルールとResourceを含むtrace配列、replay trace、診断用write planの内容が同一。capture結果と取得待ち中のspan通知も検査 |
| Guard拒否 | 成功済みreceiptがあってもlookup・load・saveを開始しない |
| 並行要求の分離 | 同じアプリの二操作を異なるRepository・ActorのProviderへ配置し、入力・取得先・保存先を検査。同じ操作の異なる要求も並行実行し、取得待ち中の呼出し元の入力変更から保存・receiptを分離 |
| 再送と要求不一致 | 成功要求は業務load/saveをせずreplayed。同じrequestIdの別入力はIdempotencyConflict |
| 同時重複 | committedとreplayedが一つずつ、DBのversionは一度だけ進む |
| rollback | receipt挿入のSQL triggerを失敗させ、状態・receipt・outboxがrollback。修復後に成功 |
| 応答不明・再接続 | コミット後に失敗応答を返してreceiptから回復。DBを閉じ再接続してもreplayed |

残るEffect固有の試験では、中断Aと成功B、capture併用、開始前中断、保存中・保存直後・業務完了後の中断、Scope解放とその失敗、通知の`aborted`、非協調Resourceの遅い完了を検証する。

意図した仕様差は中断・Scopeの存在と、Promise終了までの待機・中断の通知である。業務結果、エラー分類、保存・再送・通知失敗の扱い、共通のtrace/plan/captureを緩めて通したものではない。Effect固有のspanとの対応関係や計測時間が同一だとは主張しない。

## 独自実装の利用箇所と削減可能性

`npm run measure:effect:engine`で[機械生成の利用箇所一覧](effect-engine-inventory.json)を更新し、`npm run check:effect:inventory`で現行ソースと照合する。BabelのASTから、src/examples/scriptsの名前付きの値importを収集する。型import・node_modules・生成宣言を除く。index barrel経由を含むが、namespace import・別名再exportの推移的な呼出しグラフまでは計算しない。件数にはテストと試用コードが含まれ、利用者数ではない。

| モジュール | 物理行数 | 値importのあるファイル数 | 採用時に必要な扱い |
| --- | ---: | ---: | --- |
| Command | 19 | 12 | 宣言のFacadeは残せる。Action等への接続実装を置換する候補 |
| Action | 72 | 12 | 取得・失敗停止の汎用制御は置換候補。公開APIと詳細レポートの契約は残る |
| Process | 110 | 32 | 非同期の合成・失敗停止は置換候補。ただし既存の公開API・型・直接利用が多い |
| withReplay等 | 120 | 28 | 実行制御は置換候補。receipt照合・保存後の解決条件・永続化責務は残す |
| 実行通知 | 100 | 3 | 業務に沿った通知とcaptureの契約を維持。Effectのspanだけでは代替できない |

Command/Action/Process/replayの4ファイルは計321物理行だが、これは削除見積もりではない。型・Facade・診断・業務の再送方針が混在し、一部をEffectの上へ移すだけなら相当部分が残る。モジュールごとの全利用箇所を一度に移行しない限り、ファイル全体の削除にはならない。

**今回削除した旧実行モジュールは0、旧実行器の機能実装の全廃も0。** Command/Action/Process/replayは維持している。実行通知には中断状態を追加した。試作engineは152物理行（空行・コメント込み。正確な現行値はJSON）。これも旧ファイル合計との同機能比較ではない。

二重の実行基盤が残る場所：

- 既定実行器とEffect実行器を並存させている。
- Effect実行器が既存のProcess等のrunDetailedを受け取る互換分岐では、内側で旧実行器が動く。今回の経費承認は純粋Workflowなのでこの分岐を使わない。
- 純粋Workflowの同期評価、Resourceの依存解決、authoringのイベントキューとview実行はKoyuki側に残る。
- 外部と純粋ルールが返すResultは、engine内でEffectの失敗へ変換し、操作境界でResultへ戻す。利用者にEffectの型注釈を追加する必要はないが、橋渡しそのものはなくならない。
- DBのCAS・transaction・outbox・receipt・業務に即した回復条件は、Effectを採用してもKoyukiとアダプターの責務として残る。

## 採用判断

**継続検証。既定実行器への全面採用はまだ行わない。**

採用に有利な根拠は、同じ業務宣言で共通契約を通し、要求単位の中断とScopeを利用者のEffect学習なしに追加できたこと。以前の部分導入で失われた内部traceも保持できた。

未解決なのは、Process利用経路の二重実行器、公開されている低レベルAPIの移行、イベントキュー・viewの位置づけ、そしてコード削減の実証である。さらにEffect adapterはソースの内部計測capabilityを利用しており、公開importだけで配布できる独立アダプターにはなっていない。今回の配布物検査は公開の中断API・engine port・capture推論を対象とし、Effect adapterの配布完了を意味しない。

性能・bundleサイズ・本番Workers配備・長期互換性・OpenTelemetry export・実ユーザーの初見評価は今回評価していない。これらを採用済みとして扱わない。既存APIの移行範囲を狭めて「削除できた」とすることも避ける。

## 検証と公開状況

最終作業ツリーで以下が成功した。

| コマンド | 結果 |
| --- | --- |
| `npm run check` | 型検査成功 |
| `npm run test:effect:engine` | 共通20＋Effect固有・中断関連9＝29テスト成功 |
| `npm test` | 全1376テスト成功 |
| `npm run test:authoring:package` | TS7.0.2 / TS6.0.3、公開import、宣言生成、生成宣言consumer、capture・入力・成功・エラー推論、中断オプションの実行器への受渡し成功。既存のSQLite統合12テストと負例も成功 |
| `npm run check:package` | 配布JS33モジュール、外部実行時importなし、全宣言・Node型なしconsumer検査成功 |
| `npm run test:portable` | 既存実行器のNodeグローバルなしのブラウザ向けbundle実行成功 |
| `npm run test:effect:portable` | Effect構成のJSX・trace・再送・要求ごとの中断と分離を同じく検証 |
| `npm run test:declarations` | 47テスト成功 |
| `npm run test:model-template` | 4テスト成功 |
| `npm run check:effect:inventory` | 利用箇所一覧と現行ソースの一致を確認 |
| `git diff --check` | 成功 |

配布物の型検査には`request-cancellation-contracts.tsx`を追加した。optionsを第三引数のcaptureと混同する呼び出し、不正なsignal、誤った業務入力、executeへcaptureを渡す誤りを型エラーとして検査する。宣言生成後もその拒否と推論が保たれることを別consumerで確認した。公開engine portの単純なprobeでsignal受渡しを実行検証するが、これはEffect adapterの配布試験とは区別する。

実ブラウザUIでの操作、本番Workersへの配備、リモートCI、npm registryの再取得による新機能検証は未実施。開発tgzを別プロジェクトへインストールして検証した。既存の未コミット変更を保持し、既定実行器の全面切替、commit、push、npm公開はしていない。
