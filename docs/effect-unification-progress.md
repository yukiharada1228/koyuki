# Effect単一基盤への移行・検証記録

> 現在の公開型境界とWorkers配布物の検証は[統合後の整理](effect-followup.md)を参照。以下は初回統合時の記録で、当時のsource-only型検査と区別します。

2026-11-28。実行基盤はEffect 4.1.7へ統合した。独立adapter・実行器選択・旧既定実行経路は撤去。公開はしていない。

設計・委譲棚卸し・利用例・破壊的変更・残存コード・性能判断は[Effect単一基盤](effect-unification.md)。型検査の成功とWorkers専用型の未解決事項を分けて記録する。

## 保存と比較

- 移行前のdirty treeを`artifacts/effect-unification-baseline-path.txt`の示すtarballへ保存。元の42契約試験を元の期待値で実行し42成功。原本のソース・試験は書き換えていない。
- 最新の検証ログは`artifacts/effect-unification-validation-path.txt`が示すディレクトリ。git status/HEADも同梱。
- 保護した生成物10ファイルのSHA256はすべて一致。既存の`docs/effect-shipping-measurements.json`も原本と一致。
- 旧adapterの生成済みdistとsymlinkは消さず、`artifacts/retired-effect-adapter-generated`へ隔離。不要なdist orphanもbuild時にartifactsへ移し、公開tarballへ混入させない。

## 最終コードに対する確認

| 検査 | 結果 |
| --- | --- |
| `npm run check` | 成功 |
| `npm test` | **1,388成功、失敗/skipなし** |
| `npm run test:effect:package` | 単一core tarballを別projectへinstall。公開importだけで44契約試験成功。TS7.0.2/6.0.3の型推論・拒否control・宣言生成・宣言だけの利用・実行・browser-target VM成功 |
| `npm run test:authoring:package` | TS6/7の公開型・JSX・宣言利用。経費/休暇/登録SQLiteの並行実行、再送・rollback・Provider分離。業務guard除去/誤った保存回数のnegative controlを検出 |
| `npm run test:expense-budget:package` | 11成功、予算revision除去のnegative controlを検出。共通domain変更比較も検証 |
| `npm run test:registration:package` | 19成功。実SQLite/別OS processのreceipt・outbox・配送回復、更新・中断・shutdown失敗 |
| `npm run test:connections:package` | 51成功、公開宣言と型の拒否control。event routing/query refresh/projection除去のnegative control検出 |
| `npm run test:schema:package` | TS6/7公開importと生成宣言利用。ブランド入力・保存復元・認可・保存失敗・再操作の実行成功 |
| `npm run test:declarations` | 47成功 |
| `npm run test:authoring:quickstart` | 開発tarballの公開importで入力・失敗・一度の保存・pure core・trace成功（最終のGuard中断修正前。最終の共有契約と全体試験は後で再実行） |
| `npm run check:package` | production依存はEffectと型のみのstandard-schema/spec。外部runtime importをEffectのdeep importだけに限定し、Node型なしconsumer検査成功 |
| `npm run test:portable` | Node globalsなしbrowser bundleのVMでResource/event/query/view/opaque domain/replay/Programなど成功 |
| `npm run test:effect:portable` | 最終コードのbrowser-target VMでJSX/trace/replay/要求別中断成功 |
| `npm run test:effect:workers` | 最終コードをローカルMiniflare/workerdで2 HTTP要求、nodejs_compatなし。保存・再送・Guard・trace・capture・A中断/B成功・Scope解放成功 |
| Workers専用型 | **失敗（未解決）**。ES2022+workers-types、skipLibCheck=false。Effect自身のWebCrypto.globalThis.cryptoとKeyValueStore.Storage。coreのperformance型問題は修正済み |
| ES2022+DOM型のWorker検査 | 成功。ただしWorkers専用型の成功ではない |
| inventory/残存参照 | 成功。Effect選択・旧host/contract・非公開評価Symbol・publication WeakMapの本体参照なし。保存したdirty treeと比較。ignored archiveなしのcheckout相当でも記録hash検査成功 |
| `git diff --check` | 成功 |

新たな試験で、非同期Scope解放defectと、非協調的Guardの中断・遅延通知抑制・業務I/O禁止も検証した。

## 計測と限界

`docs/effect-unification-measurements.json`に新しい3 runsを保存。前回JSONは保持。旧既定実行器と新基盤を同一processで交互、各30 samples/100 warmups/100 repetitions、MemoryShipping・記録無効で計測する。module/DB/network/startupの時間とは区別する。検査プロセスを終了してから最終測定したが、PC全体の他負荷は統制していない。

総行数とbundle容量は増加し、メモリ業務のwarm実行も遅くなった。正確な数値と、移動を含む削除/追加行数は設計資料とinventoryを参照。性能・容量の改善を達成したとは報告しない。

## 未検証・未解決

Workers専用型の上流参照問題、実Chrome UIでの検証、Cloudflare/D1への実デプロイ、外部サービスの実運用、初見の人間による使いやすさ評価は未解決/未実施。GitHub CIを実行した結果ではなく、ローカルの検証結果である。npm公開・GitHub push・本番deployは行っていない。既存の未コミット変更を保持し、今回の変更も未コミット。
