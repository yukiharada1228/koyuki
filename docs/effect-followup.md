# Effect統合後の型境界と実行境界の整理

以下は2026-11-28のローカル作業記録。以後のpushと全8 job成功は[2026-11-29のGitHub CI記録](releases/ci-validation-2026-11-29.md)を参照。

2026-11-28。Effectを唯一の実行基盤とする構成を維持し、Workers専用型・公開宣言・実行境界の重複を順に整理した。npm公開・push・本番deployはしない。

## 1. Koyuki利用側のWorkers専用型を修正

原因は、利用者に不要な`Workflow.toEffect`・`Action.toEffect`・Contextの`service`・内部の宣言解釈型が公開d.tsへ漏れていたことだった。これらの型がEffectの広い宣言グラフを読み込み、WorkersにないStorage/globalThis.crypto参照まで伝播していた。

内部能力には`@internal`を付け、TypeScriptの`stripInternal`で公開宣言から除外した。公開のAction/Mutation/Context/Operationの型は、業務の入力・成功・失敗とJSX構成を表す。内部のEffect graphを公開APIとして要求しない。Workflowの生成は`workflow`などの宣言APIを使い、内部コンパイラーだけがgraphを構築する。`Context.Provider`は関数プロパティとして型を宣言し、隠したserviceの代わりに誤ったContextの型拡大が許されないよう、入力/出力の型関係を維持する。

これは外部パッケージの書き換えやglobal型の追加ではない。次の対照試験で範囲を明確にした。

- 配布tarballを別projectへinstall。公開importだけでWorkers型によるTS7.0.2/6.0.3の厳密検査、宣言生成、生成宣言だけの利用が成功。
- `lib: [ES2022]`、`types: [@cloudflare/workers-types]`、`skipLibCheck: false`。DOM/Node型を加えない。
- `--listFilesOnly`でlib.dom、@types/node、Effect内部の宣言が読み込まれないことを検査する。
- 不正入力、内部toEffect/serviceへのアクセス、Contextの不正な型拡大を型検査で拒否する。
- Effectの型を**直接**importする対照では、従来のStorage/cryptoエラーが再現する。Effect自身のWorkers型の上流問題は未修正であり、Koyukiの内部ソースをWorkers型だけでビルドできるという意味ではない。ライブラリ内部のビルドは引き続きES2022+DOM型を使う。

### Wrangler生成型と実行

Cloudflareが推奨する[Wranglerによる型生成](https://developers.cloudflare.com/workers/languages/typescript/)も検証する。Wrangler 4.169.0で生成したruntime型を、ESNext/Bundler設定でTS6/7とも検査した。ここでもDOM/Node型とskipLibCheckは使わない。パッケージのWorkers型ではNodeNext、Wrangler生成型ではBundlerを使った結果を区別する。

ローカルの配布物検証は二つの環境で行う。

| 環境 | 日付・flags | 範囲 |
| --- | --- | --- |
| stable Miniflare 4.20260730.0 / workerd 1.20260730.1 | 2026-08-06、flagsなし | 従来の比較環境。Worker内のprocess/Buffer不在を検査 |
| Wrangler 4.169.0同梱のMiniflare 5.20261127.0-beta / workerd 1.20261127.1 | 2026-11-28、no_nodejs_compatとno_nodejs_compat_v2 | 現在のWrangler生成型と同じ設定。Node互換を明示的に無効化 |

新しいWrangler/workerdでは互換日付によりNode互換が既定になるため、現在の設定では両方を明示的に無効化する。Miniflare 5は公式の`convertV4MiniflareOptions`で設定を変換する。Koyukiの実行器を別に用意するものではなく、検証ツール側のAPI差を扱う。

各環境で2 HTTP要求。配送の保存・receipt再送・内部trace/capture・Guard前の業務I/O禁止・要求Aだけの中断・要求Bの保存・Scope解放を、インストールした配布物で確認する。実D1や本番Cloudflareへ接続する試験ではない。

```sh
npm run test:effect:workers
# 型だけを再検査する場合（実行検証は省略）
npm run test:effect:workers:types
```

古いsource-only verifierと/tmp固定ポインターに依存する型検査は撤去した。新しいgateは毎回一時projectを作り、公開tarballと固定版の検証用依存をインストールする。検証用Wrangler/Miniflareはコアのproduction dependencyではない。

## 2. 重複する境界を共通化

Action・Mutation・Resource・Processの通常実行とcommitに重複していた非同期のreport生成を、内部の`evaluateAsync`へ共通化した。これは新しいランナーではなく、同じEffect graphを実行する既存の公開run境界を一箇所へ集めるもの。Result↔Effect変換、元DTOの参照同一性保持、trace/planの返却を共通にする。

Operationのreceipt経路にも、既存の`domainResult`を使用し、同じEffect.match変換を再定義しない。非commit Processはplanを公開しないという契約を明示し、入れ子の保存がある場合の回帰試験を追加した。

通知は既にEffect PubSub/Scopeで配送する。Koyukiに残るcallback登録の識別と同期通知境界は、subscribe/unsubscribeの公開契約を保つために必要である。traceの業務名・選択値・公開span ID・独自clockでの期間への投影も残す。保存や再送の意味を削って行数だけを減らす変更は行わない。

DTO Resultは純粋関数・snapshotのデータ契約として維持する。今回、無条件のretryや型アサーションによる接続の緩和は追加していない。generic saveの状態保持とbroad saveの戻り値を区別する既存の型検査も維持する。

## 3. 配布物・計測・コミット

初回統合時の性能JSONは保持し、今回の3 runsは`effect-followup-measurements.json`へ保存した。比較相手は旧独自実行器ではなく、**今回の修正前のEffect統合版**。各30 samples/100 warmups/100 repetitions、MemoryShipping、DB/network/module起動は除外。検査プロセス終了後に測ったが、PC全体の他の負荷は制御していない。測定スクリプトは既存ファイルの上書きを拒否する。

| µs（各runの中央値の範囲） | 整理前のEffect版 | 整理後 |
| --- | --- | --- |
| construct_us | 4.85〜5.06 | 4.99〜5.07 |
| success_first_us | 95.65〜98.52 | 93.83〜97.27 |
| success_warm_us | 61.20〜62.82 | 59.17〜62.66 |
| failure_warm_us | 38.60〜40.88 | 38.82〜40.42 |
| replay_warm_us | 19.47〜20.09 | 19.17〜20.20 |

配送bundleはraw 105295 → 105338 bytes、gzip 34957 → 34977 bytes。性能・容量の改善は今回の根拠としない。公開型の分離と、同じ契約を実装する箇所の削減が目的である。

今回だけのframework物理差分は追加91行・削除38行。内部宣言の注釈やfactoryも含むため、総行数の削減ではない。`effect-followup-inventory.json`に比較条件とファイル別差分を記録。初回移行からの累積は`effect-unification-inventory.json`で確認する。

### 検証結果

- `npm run check`と全1,389テスト成功。非commit Processの入れ子plan回帰試験を含む。
- 公開tarballの44契約試験、TS6/7の宣言生成・生成宣言だけの利用・選択値capture・中断成功。
- Workers専用型とWrangler生成型はTS6/7で成功。全3公開入口、入力/成功/エラーの正確な推論、拒否controlを検査。stable/current workerdの実行成功。
- authoring配布物の経費・休暇・登録SQLite並行実行とrollback/replay、Quick Start成功。
- 予算付き経費11、接続/イベント/Query/View51、登録19、宣言解析47テスト成功。認可/予算revision/配送/refreshを除去するnegative controlも検出。
- 既存businessのTypeScript 6配布物検証は878テスト成功。64段階・62 request fields、宣言生成、15不正定義、型を緩める対照の拒否も確認。
- スキーマ配布物はTS6/7成功。入力前I/O禁止・保存復元・IDの型・保存失敗の契約を保持。
- 配布物境界検査、Node globalsなしのbrowser-target VM、inventory検査、`git diff --check`成功。
- 保護対象の生成物10件のSHAと、従来の性能JSONは維持。初見の人間による評価・実ブラウザUI・本番D1・外部サービス運用・GitHub CIの実行は今回行っていない。

検証を終えた変更はローカルコミットにまとめる。既存の生成出力10ファイルはコミット対象にせず未追跡のまま保持する。作業開始時のdirty treeは`artifacts/effect-followup-baseline-path.txt`の示すアーカイブへ保存。最終ログもartifactsへ保存し、npm公開・push・deployは行わない。

初回統合の設計と履歴は[Effect単一基盤](effect-unification.md)、その時点の検証記録は[初回統合の記録](effect-unification-progress.md)。この資料が以後の型境界の結果を示す。
