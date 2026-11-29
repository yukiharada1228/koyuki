# 固定ソースから得た判断

ソースの通常調査とreaによる配布物解析を区別する。リンクは調査時の固定コミット。以下は採用理由と適用しない範囲であり、上流の全機能・全テストを再現した記録ではない。

## React

基準：`edae846a9a17442c00429f2b15375afbfa0376c9`。

| 読んだ境界 | 観察したこと | Koyukiでの判断 |
| --- | --- | --- |
| [index.js](https://github.com/react/react/blob/edae846a9a17442c00429f2b15375afbfa0376c9/packages/react/index.js)、[ReactClient.js](https://github.com/react/react/blob/edae846a9a17442c00429f2b15375afbfa0376c9/packages/react/src/ReactClient.js) | 公開入口からJSX/Context/Hooks等へ分離。公開名の列挙と実装の場所は同じではない | Koyukiも一つの推奨入口を作る。内部ファイル数と利用者が覚える概念数を別に扱う |
| [ReactJSXElement.js](https://github.com/react/react/blob/edae846a9a17442c00429f2b15375afbfa0376c9/packages/react/src/jsx/ReactJSXElement.js#L170) | Elementはtype/props/key等の記述。開発版ではprops/elementをfreeze。createElementはcomponentを呼ばない | 宣言の生成と業務実行を分離。開発時freezeは深い不変性・DB整合性の保証ではない |
| [ReactHooks.js](https://github.com/react/react/blob/edae846a9a17442c00429f2b15375afbfa0376c9/packages/react/src/ReactHooks.js#L24) | Hookは現在のdispatcherを参照。useContextの表面とrenderer実装が分かれる | 同期の構成評価中だけHookが有効という範囲を明確化。非同期処理中に呼ぶHookを暗黙に許可しない |
| [ReactContext.js](https://github.com/react/react/blob/edae846a9a17442c00429f2b15375afbfa0376c9/packages/react/src/ReactContext.js#L14)、[ReactFiberNewContext.js](https://github.com/react/react/blob/edae846a9a17442c00429f2b15375afbfa0376c9/packages/react-reconciler/src/ReactFiberNewContext.js#L82) | Contextの内部値とrendererのpush/popで範囲を管理。Providerはcontext自身 | 短いProvider記法より要求隔離が重要。内部の可変_currentValueをそのまま共有Actorへ使わない |
| [ReactFizzHooks.js](https://github.com/react/react/blob/edae846a9a17442c00429f2b15375afbfa0376c9/packages/react-server/src/ReactFizzHooks.js#L271) | serverでも現在のrequest/task/componentを準備し、エラー時を含めHook状態をresetする | サーバーだから共有グローバルを放置してよいわけではない。構成中の一時スタックと要求別実行環境を区別する |
| [ReactCacheImpl.js](https://github.com/react/react/blob/edae846a9a17442c00429f2b15375afbfa0376c9/packages/react/src/ReactCacheImpl.js#L61) | cacheはdispatcherに結び付く。dispatcherなしでは通常呼び出しへ戻る | 共有の寿命とキーを明示する。Resourceの要求内共有と、永続receiptの冪等性を同じcacheと呼ばない |
| [ReactChildren.js](https://github.com/react/react/blob/edae846a9a17442c00429f2b15375afbfa0376c9/packages/react/src/ReactChildren.js)、package.json | children、key、サブパスと条件付きexportsは独立した契約 | JSX兄弟の順番を業務接続型の証明にしない。keyは安定operation/event IDの代替にしない |

公式の説明も照合した：[Components and Hooks must be pure](https://react.dev/reference/rules/components-and-hooks-must-be-pure)、[Reusing Logic with Custom Hooks](https://react.dev/learn/reusing-logic-with-custom-hooks)。KoyukiにはReactの再描画・Effect Hookを導入せず、構成時の無副作用と通常の関数再利用という部分を採る。

## LangChain.js

基準：`f8879c4b43152a82ca5282306b19df1b84b3dd65`。配布実験は`@langchain/core@1.5.1`。以下のソース位置と配布実験は別の根拠であり、バージョンの文字列だけでバイト同一としない。

| 読んだ境界 | 観察したこと | Koyukiでの判断 |
| --- | --- | --- |
| [Runnable/base.ts](https://github.com/langchain-ai/langchainjs/blob/f8879c4b43152a82ca5282306b19df1b84b3dd65/libs/langchain-core/src/runnables/base.ts#L125)、[types.ts](https://github.com/langchain-ai/langchainjs/blob/f8879c4b43152a82ca5282306b19df1b84b3dd65/libs/langchain-core/src/runnables/types.ts) | invoke/batch/stream等を共通化。RunnableはI/Oとoptionsを型に持つが業務E型はない | 共通した呼び方を参考にする。全域を一つのclassに寄せず、業務Eを失わない |
| [pipeとgetGraph](https://github.com/langchain-ai/langchainjs/blob/f8879c4b43152a82ca5282306b19df1b84b3dd65/libs/langchain-core/src/runnables/base.ts#L588) | 明示した合成からgraph。基本の入出力schemaにはunknown相当の部分もある | graphは宣言構造の図。図のschemaや関数名から全仕様を推定しない |
| [RunnableBinding](https://github.com/langchain-ai/langchainjs/blob/f8879c4b43152a82ca5282306b19df1b84b3dd65/libs/langchain-core/src/runnables/base.ts#L1315)、[config.ts](https://github.com/langchain-ai/langchainjs/blob/f8879c4b43152a82ca5282306b19df1b84b3dd65/libs/langchain-core/src/runnables/config.ts#L51) | 設定を束縛したwrapper、metadata/configurableのマージ、tagの集合化、timeoutの最小値、signal合成 | 不変な設定束縛は参考。認証・認可・保存先は汎用metadataマージに入れない。mergeの優先順位を明記 |
| [ensureConfig](https://github.com/langchain-ai/langchainjs/blob/f8879c4b43152a82ca5282306b19df1b84b3dd65/libs/langchain-core/src/runnables/config.ts#L153)、[ALS provider](https://github.com/langchain-ai/langchainjs/blob/f8879c4b43152a82ca5282306b19df1b84b3dd65/libs/langchain-core/src/singletons/async_local_storage/index.ts) | 暗黙config継承。runId/runNameは親から無条件に継承しない。global ALS/mockの供給口を持つ | 親子traceの識別が重要。KoyukiではEffect Contextを中心にし、独自のNode ALS供給を二重に作らない |
| [Sequence](https://github.com/langchain-ai/langchainjs/blob/f8879c4b43152a82ca5282306b19df1b84b3dd65/libs/langchain-core/src/runnables/base.ts#L1944) | 各戻り値を次へ渡す。fromの中間段階は型を消して保持する | 失敗Resultをデータとして渡すだけでは講演の合成を満たさない。typed pipeとfromの保証を分けて実験 |
| [Map](https://github.com/langchain-ai/langchainjs/blob/f8879c4b43152a82ca5282306b19df1b84b3dd65/libs/langchain-core/src/runnables/base.ts#L2297) | invokeは兄弟のPromiseをまとめる。batchのmaxConcurrencyとは実装境界が違う | 並列数とResource共有の対象境界を明記。Effect.forEach/cachedを用い、独自worker poolを作らない |
| [Retry](https://github.com/langchain-ai/langchainjs/blob/f8879c4b43152a82ca5282306b19df1b84b3dd65/libs/langchain-core/src/runnables/base.ts#L1740)、[signal.ts](https://github.com/langchain-ai/langchainjs/blob/f8879c4b43152a82ca5282306b19df1b84b3dd65/libs/langchain-core/src/utils/signal.ts) | wrapperで処理を再試行。signalとのraceは呼び出し元の待機を中断するが、非協調I/Oを巻き戻さない | retry範囲と保存結果不明の契約を最優先。読み取りとコミット済み通知再送を分ける |
| [streamEvents](https://github.com/langchain-ai/langchainjs/blob/f8879c4b43152a82ca5282306b19df1b84b3dd65/libs/langchain-core/src/runnables/base.ts#L855)、callbacks/manager.ts | 内部イベント・run ID・入力/出力・callbacksを組み立てる。観測にも実行入口がある | 一実行に対する観測の契約へ適用。二度実行、既定のpayload収集、observer障害による確定結果の破壊を防ぐ |
| [graph.ts](https://github.com/langchain-ai/langchainjs/blob/f8879c4b43152a82ca5282306b19df1b84b3dd65/libs/langchain-core/src/runnables/graph.ts)、[Serializable](https://github.com/langchain-ai/langchainjs/blob/f8879c4b43152a82ca5282306b19df1b84b3dd65/libs/langchain-core/src/load/serializable.ts#L177) | graph上のID、表示名、namespace、serialization可否を分ける。全ての関数が復元可能ではない | 永続operation/event ID、graph node ID、表示名を区別。inspectできることと永続再開可能性を混同しない |
| [standard-tests/base.ts](https://github.com/langchain-ai/langchainjs/blob/f8879c4b43152a82ca5282306b19df1b84b3dd65/internal/standard-tests/src/base.ts)、runnables/tests/ | 共通契約を実装者へ適用し、対応能力も明示 | Repository/receipt/outbox等にも同じ契約fixtureを適用。非対応能力を成功扱いしない |

公式Reference：[RunnableConfig](https://reference.langchain.com/javascript/langchain-core/runnables/RunnableConfig)、[RunnableSequence](https://reference.langchain.com/javascript/langchain-core/runnables/RunnableSequence)、[streamEvents](https://reference.langchain.com/javascript/langchain-core/runnables/Runnable/streamEvents)。

## Koyukiの現状を捨てずに疑う

- `composition.ts`は同期Hook範囲とProviderを持つ。React dispatcherの目的に似た分離はあるが、Nodeは現状evaluateクロージャであり、未評価の構成DTOとは違う。
- `authoring.ts`は宣言型、登録、route検査、guards、実行観測、配送を含む。責務の整理と公開入口の簡素化はまだ余地がある。
- `wiring.ts`は型付きneedsと宣言参照、構成時の循環/重複検査、要求別Effect.cachedを既に持つ。LangChainにあるから新設する機能ではない。
- `operation-runtime.ts`はEffectのScope/中断/直列化と保存中のuninterruptible境界を使う。`receipt-program.ts`は業務の回復方針であって、汎用schedulerではない。
- `execution.ts`、`observation.ts`、`instrumentation.ts`、`structure.ts`は実行通知、選択値、既存APIの橋渡し、構成図を持つ。一実行からの詳細取得は既に成立している。
- `workflow.ts`は型付き合成に加え、旧Mutation/htの表現も含む。新設計で残す責務は分けるが、利用調査なしに未使用と断定しない。

上流の大きさに合わせてpackagesを増やす提案はしない。まず一つの業務で境界と推奨入口の最小形を検証する。
