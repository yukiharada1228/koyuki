# 1.xで維持する契約

これは1.0.0以降に採用する互換性方針です。alpha.13を基準に1.0.0-rc.1で確定する方針であり、1.0.0の公開やalphaへの遡及保証ではありません。実装・Reference・既存の試験を照合して、維持する動作と利用側の責任を決めています。新APIや新しい実行器は追加しません。

## 採用する方針

Reactの関数コンポーネント・props・Context・Hooks・JSXで業務を構成し、業務判断は独立したTypeScript関数で書きます。構成と実行を分け、失敗停止・保存境界・再送の意味を安定させます。ReactとEffectの内部構造そのものはKoyukiの互換性契約にしません。

利用者向けの要約は[保存と実行のReference](../website/content/reference/contracts.md#1xの互換性方針)、公開前の確認は[安定版の公開条件](stable-release.md)にあります。

## 公開範囲

| 入口 | 維持する用途 |
| --- | --- |
| koyuki/core | Result・同期Workflowによる業務関数の合成 |
| koyuki | 取得・計算・保存・再送・観測・transactionの接続と関連の型 |
| koyuki/react-server | 型付き操作宣言、Reactによる登録・更新・解除とdispatch |
| koyuki/testing | 明示したモデルの探索・サンプリング・反例の縮小 |

正確なexportと型宣言は[API inventory](../website/api-inventory.json)と[公開API一覧](../website/content/reference/catalog.md)を基準にします。alpha.13の基準は四入口・96件のexport記録であり、96個の独立した関数という意味ではありません。公開型と、返されたオブジェクトの公開メソッドも対象です。

Action・Process・Target・business等も現在の公開APIであり、React中心の教材に載せないことを理由に互換性の対象外へ落としません。最初の利用導線はWorkflowとReact部品に絞り、共通の取得・保存が必要になったときにこれらを使います。削除が必要になればmajorの移行作業にします。

package.jsonのexportsにないdist内部へのimport、toEffect・非公開の観測登録・React host設定は対象外です。サンプルのRepository・HTTP adapter・Hook名もSDKの公開APIではありません。ただし、掲載例の契約を変更するときは利用者への説明と試験を更新します。

## 維持する振る舞いと責任

以下のIDは保守時の照合用です。各項目の試験は具体的な振る舞いの証拠であり、任意の関数や任意のDBに対する形式的な証明ではありません。

| 契約 | Koyukiが維持すること | 利用側が決めること・保証しないこと | 根拠となる試験 |
| --- | --- | --- | --- |
| C01 公開型と接続 | strictの対応TSで入力・成功・エラー型を保持。不正な隣接関数、操作の入力、操作宣言の入出力を変える代入を拒否。配布d.tsと生成宣言からも使える | unknownの外部入力の検証、ブランド付きID、業務の状態Unionはドメインが定義。anyや型アサーション、構造上同じstring IDの取り違えまで防ぐものではない | [操作型](../tests/react-operation-name.test.ts)、[配布consumer](../scripts/test-react-server-package.mjs)、[推論](../tests/transition-inference.test.ts) |
| C02 Resultと純粋な合成 | Resultのok/valueとerrorの形、Workflowの同期run、宣言順の成功値受け渡し、errでの後続停止、branchで選んだ経路だけの実行を維持。通常の関数として再利用できる | 関数の純粋性、業務仕様の正しさ、入力の不変性は利用側の責任。全入力を自動clone/deep freezeしない | [Result境界](../tests/result-boundary.test.ts)、[関数再利用](../tests/workflow-input.test.ts)、[分岐](../tests/branch.test.ts) |
| C03 操作の識別 | 同じ宣言オブジェクトで登録・executeし、同名の別宣言への誤配送を拒否。空白・前後空白の名前は自動trimせず拒否。有効な重複登録ではハンドラーを呼ばない | オブジェクトの同一性はプロセス内の接続用で、永続IDや認可ではない。executeByNameはunknown境界で、入力検証・認証を追加しない | [名前・重複](../tests/react-operation-name.test.ts)、[同名別宣言](../tests/react-server.test.ts) |
| C04 rootの寿命 | renderAsyncはcommitと登録検査を待つ。executeは現在commit済みのハンドラーを一度呼ぶ。終了後は新規受付を拒否し、開始済みの呼出しは元のハンドラーを保つ | renderAsyncはpassive Effectや業務完了待ちではない。登録エラーはcommitのrollbackではない。unmountは開始済みI/Oを取り消さず、その完了も待たない。renderやEffectへ利用者が書いたI/Oの純粋性は検査しない | [Reactライフサイクル](../tests/react-server.test.ts)、[登録回復](../tests/react-operation-name.test.ts) |
| C05 一回の業務実行 | 取得・判断に失敗すれば、その後の判断・保存を呼ばない。通常の一回のmutation実行で成功経路のsaveを一度呼ぶ。runDetailedは同じ実行へ詳細を付け、診断のために再実行しない | root.executeだけでは保存・Result・再送は追加されない。runとrunDetailedの両方を呼べば二回実行。複数effectの原子性、callback内部の複数書込み、別要求との二重保存防止は別の契約 | [Process](../tests/process.test.ts)、[詳細の一回実行](../tests/process-detail.test.ts)、[Action](../tests/detailed-load.test.ts) |
| C06 失敗と例外 | 想定内のerrと想定外のthrow/rejectを区別。例外を暗黙に業務エラー・成功・再試行へ変換しない。明示したfromThrowable/fromPromiseとtransaction固有の包み方はReferenceどおり維持 | HTTP statusへの変換、ログ送信、業務エラーの内容はアプリが定義。rootのonErrorは業務ハンドラーのrejectを自動収集する入口ではない | [例外境界](../tests/result-boundary.test.ts)、[rootのreject](../tests/react-operation-name.test.ts)、[transaction](../tests/transaction.test.ts) |
| C07 要求の分離 | 呼出しごとの入力・実行情報・観測結果を混同しない。開始済みハンドラーは捕捉済みのクロージャを保持。withReplayのsnapshotは照会前に要求を所有し、非対応入力は業務I/O前に拒否 | 共有Actor Providerを要求ごとに上書きしない。外側の可変オブジェクトやDB接続を不適切に共有した場合の分離は保証しない。すべてのAPIでsnapshotするわけではない | [並行Process](../tests/process.test.ts)、[Actorクロージャ](../tests/react-server.test.ts)、[要求snapshot](../tests/replay-snapshot.test.ts) |
| C08 receiptによる再送 | foundならcommandを呼ばずreplayed。missingならその呼出しでcommandを一度実行。明示したresolveAfterだけで再照会し、commandを二回目に実行しない。照会失敗をmissingと扱わない | requestIdのscope、操作・操作者・入力一致の検証、保持期間、一意制約、状態とreceiptの原子的保存はRepository。並行した二つのmissingに対し、Koyuki単体がcommand全体を一回にするわけではない | [再送](../tests/replay.test.ts)、[回復後の詳細](../tests/replay-detail.test.ts)、[実DB fixture](../scripts/test-booking-alpha11-study.mjs) |
| C09 保存と配送 | transaction境界のcommit/rollback・結果不明・host違反の扱いを維持。教材の原子的保存＋配送構成では、保存失敗で配送せず、通知・ack失敗でも保存済み成功を保持する | DBのCASと原子性、状態・receipt・outboxの同時保存、受信側のevent.id重複排除、保留分の再配送・lease・認可をadapterで実装。外部exactly-onceは保証しない。これはrootやwithReplayに自動内蔵された配送機能ではない | [同期Tx](../tests/transaction.test.ts)、[非同期Tx](../tests/async-transaction.test.ts)、[配送](../tests/registration.test.ts)、[D1](../scripts/test-react-workers-package.mjs) |
| C10 traceとcapture | 公開reportの形、実行した宣言ステップと成否、明示した選択値、最終結果とattemptの区別を維持。未実行の内部ルールを観測したことにしない | Workflow.inspectのcapture例外はthrow、Process/ReplayのrunDetailedではobservationErrorsへ分離。Actionはcapture引数を公開しない。全入力の自動監査、任意関数の内部解析、traceとcaptureの同じ粒度は約束しない | [Workflow観測](../tests/workflow-observation.test.ts)、[Process観測](../tests/process-observation.test.ts)、[再送capture](../tests/replay-capture.test.ts) |
| C11 明示的な再試行と並行処理 | retryEffectは安全性の宣言・最大回数・signalに従い、非協調I/Oの確認済み成功を中断へ置き換えない。collectEffectsは並行数を制限し、業務失敗を入力位置で集約、例外では新規開始を止め開始済みを待つ | 安全性の根拠、下流I/Oの中断対応、結果不明時のreceipt回復は利用側。root全体への暗黙キャンセル、無条件の書込みretry、自動rollbackは追加しない | [retry](../tests/retry.test.ts)、[並行集約](../tests/collection-effects.test.ts) |
| C12 検証と試験支援 | combineの最初のerrとcollect系の全件集約を区別。schemaParserはStandard Schema境界。モデル探索のpassed/limited/defectとsamplingを区別し、構成図は宣言を業務I/Oなしで読む | 評価済みResultを集約しても元の関数実行を取り消せない。Schemaは認可ではなく、モデルは業務仕様を自動抽出しない。サンプリングは全探索の証明ではない | [集約](../tests/combine.test.ts)、[Schema](../tests/schema.test.ts)、[モデル](../tests/finite-model.test.ts)、[構成図](../tests/flow-structure.test.ts) |

## 永続IDと観測名を分ける

操作・request・eventの安定した文字列を、自動採番やSymbolへ置き換えません。入力検証や重複検査の範囲は各Referenceどおりで、全root・全グループ・DB全体の一意性を自動で保証するものではありません。

businessの既定の永続操作IDはnameと操作キーをドットで連結します。1.xでこの既定の構成方法を黙って変えません。アプリがname・キー・operationの実装を変える場合は、既存receiptと外部イベントへの影響を確認します。外部配送先は明示し、型や関数名から推測して配線しません。

traceのstep名は診断の表示名です。利用者が宣言した名前をreportへ対応させる契約は維持しますが、内部helperの配置、stack trace、Error.messageの全文、ログの書式、診断用Mermaidテキストの完全一致は固定しません。公開のResultタグ・report構造・明記したエラークラスやcause/outcome等の公開プロパティは互換性の対象です。Error.messageの文字列分岐を業務判定に使わないでください。

## 変更の判断

| 変更 | 1.xでの扱い |
| --- | --- |
| 公開入口・関数・型・返された公開メソッドの削除、必須引数の追加、対応入力の縮小 | major。非推奨化・代替・移行例を先に用意 |
| 成功値やエラーUnionへ分岐を追加し、既存の網羅的な処理を壊す | major。単に「エラーが一種類増えるだけ」としてminorにしない |
| 失敗停止、保存回数、再送・例外・commit不明・観測の意味の変更 | major。旧契約と新契約を同じ期待値で混在させない |
| 永続操作IDの既定形式、公開のreceipt/reportの意味を変える | majorとデータ移行の説明。DB固有のschema移行はadapterで所有 |
| TS推論がunknownへ落ちる、生成d.tsから使えなくなる、対応環境・peerの最低条件を引き上げる | major。内部だけの変更という理由では除外しない |
| 型付き操作のような不正接続を後から型で拒否する修正 | 影響を明示。1.xで公開型の受入範囲を狭める場合はmajorで扱う。alpha.13の修正を1.xのpatch前例にしない |
| 既存の有効な利用を維持した新API・任意設定・入力の拡張 | minor。既存の型推論や網羅性を壊さないことを確認 |
| 契約どおりに戻す実装修正、内部のEffect/React adapterの改善、説明の訂正 | 有効な利用の型・動作・対応範囲を保つならpatch。意味や入力を変えるなら上の判断へ戻る |

非推奨化は削除ではなく、1.xの間は元の契約を維持します。型を狭める修正やセキュリティ修正でも、互換性への影響と移行方法を隠しません。任意のTypeScriptメタプログラムで宣言テキストが同一になる保証ではなく、公開の入力・成功・失敗型と、掲載・検査した利用方法を維持します。

Effectの内部API、Fiberの並べ方、React host内部のノード、非公開のSymbol/WeakMap、ファイル分割は変更可能です。外から観測される契約を保つ限り、これらの実装を固定しません。Reactの全バージョンの全挙動を独自に再現する契約も持ちません。

## 対応環境と対象外

対応環境の基準は[安定版条件の表](stable-release.md#第一版の対応範囲)です。配布manifestのpeer範囲と、実際に実行検証した版を区別します。Node・React・TS・workerdの将来版、Bun/Deno/CommonJS、任意ブラウザを未確認のまま対応済みとしません。Workersの既知のnode_compat_v2制約も維持して表示します。

次は初回1.xの約束へ含めません。

- ドメイン状態・検証・必要データ・業務順序・イベント送り先の自動推測。
- React stateの永続化、React DOM/RSC、業務の長時間永続スケジューラー。
- 任意のDB・外部通知の原子性、全体exactly-once、認証・認可の自動生成。
- 人間の使いやすさや第三者本番運用の実証済みという主張。現在は保守者とAIの限定的な評価です。

## 保守時の手順

1. 変更する公開入口・型・メソッドと、C01〜C12のどの意味に触れるかを特定します。
2. API inventoryとReferenceを比較し、既存consumerをそのまま型検査・宣言生成・実行します。inventoryを再生成するだけで互換と判定しません。
3. 該当する型・実行・保存・再送の試験を行い、必要な環境で検査します。[安定版のコマンド](stable-release.md#実行するコマンド)を基準にします。
4. 型や意味が変わるなら、変更区分・影響・移行例を記録します。公開直前は同じSHAのCIと公開tarballの検証を揃えます。

今回の決定は公開APIを増減せず、alpha.13の既存契約を維持する範囲を定めるものです。これだけで1.0.0を公開したり、npmタグ・依存版・実DBを変更したりしません。
