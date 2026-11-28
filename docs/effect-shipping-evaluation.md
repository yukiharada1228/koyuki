# 配送業務への移行とEffect採用判断

> この本文は移行前の評価記録です。現在の未公開版は[Effect単一基盤](effect-unification.md)へ移行しました。過去の数値・判断を保存し、現在の結果と区別します。

2026-11-28の未コミット開発版。**任意アダプターとして維持する**ことを提案する。既定実行器への切替、npm公開、GitHub pushは行っていない。

## 選定と実装

残るProcess用途は配送、登録メール送信・lease配送、予算承認の比較、低レベルAPIと多数の試験。配送は既に検証→注文取得→国内/国際便選択→見積取得→保存という独立した業務を持つため選んだ。メール送信を取得Resourceへ押し込むような変更は避けた。

既存の`src/shipping/domain.ts`と`feature.ts`のルール・ポートを再利用した。注文取得と見積取得は直列で、サービス選択後にそのサービスの見積を取得する。保存まで含む既存例なので架空の業務を新設していない。要求の再送を扱うため、既存例になかったrequestId・操作者Guard・receiptと保存時イベントを追加した。これは移行前と全く同じ機能量ではない。

`src/shipping/application.tsx`：

```text
Guard（receiptを含む業務I/Oの前）
  → receipt確認
  → Resource: validate-shipping
  → Resource: load-shipping-order
  → Resource: select-shipping-service
  → Resource: fetch-shipping-quote
  → 純粋Workflow: accept-shipping-quote
  → 注文/receipt/outboxのcommit
  → イベント配送
```

JSX・props・Context・Hooksによる利用例は[配送ガイド](../src/shipping/README.md)。既存の配送demoもこの経路をEffectで動かす形へ更新し、通常のTypeScript実装との結果一致を確認した。フレームワーク全体の既定実行器は変えていない。

公開APIの追加やコア・アダプターの実装変更は不要だった。新経路の計算は純粋関数・Workflowで、Process、Effect.runPromiseの入れ子、独自の実行ループはない。依存取得の順序はResourceグラフが実行し、Effectは公開invocationを通して取得→計算→commitと再送・中断を調停する。Resourceグラフ自身は引き続きKoyukiのPromise実装である。

## 業務契約と比較範囲

`src/effect-shipping.test.tsx`は同じ`shipment`宣言と期待値を既定/Effectへ適用する。

- JP/USによるサービス選択、元のProcess実装との成功結果とI/O順序の一致。
- 不正入力、注文なし、注文が閉じている、見積取得失敗、料金超過、保存失敗、予期しない例外。それぞれ元のProcessを同じ保存/再送境界で包んだ比較版とも結果を比較。
- Guard拒否ならreceipt・注文・見積・保存の呼び出し0。
- 同時重複要求で更新・receipt・outboxは一つ。同じrequestIdで違う入力は拒否。別操作者のreceiptは返さない。
- 保存失敗時に配送しない。通知失敗時は保存済み結果を保持。
- accept-shipping-quoteの内部traceとResourceのcaptureを保持。

元Processには`shipping-service:yes/no`や`ensure-shipping-order`の細かなtraceがあった。Resource版では選択用の普通の関数selectServiceを利用し、Resourceステップとquoteの呼び先が残る。**traceの表示構造は完全互換ではない**。業務結果・失敗停止・呼出順序の同一性と、表示名の同一性を区別する。

`shipping-baseline.tsx`は元Processの検証・取得・選択・見積・計算を、共通のsave/replay HooksとGuardで包む比較専用コード。元のbindMutationによるsaveを外へ移したもので、比較版自体も新規追加した。元のAPIにはイベントがないため、この比較版にイベント公開は追加していない。イベントの契約は新宣言を使う既定/Effect間で等しい期待値を検証する。速度測定も比較版ではなく、同一の新宣言同士を測る。

MemoryShippingは比較用のインメモリアダプターであり、同期区間でCASとreceipt/outboxを変更する。再起動後の復旧・実DB・複数プロセスに対する保証ではない。既存の経費SQLite共通試験でcommit不明・再接続・receipt失敗のrollbackを継続検査しているが、それを配送用DBの検証と呼ばない。

## 保守負担と実際の削除

- 旧Command/Action/Process/withReplayモジュール削除：**0**。
- 元の配送関数削除：**0**。既存テストと他の利用者のためcreateShippingAction/shippingPlainを保持。
- 配送demoのProcess利用1か所を新Applicationへ置換。app生成・request envelope・結果のunwrapが増え、コード削減ではない。
- 新経路のResourceは4つ、Contextは2つ、Operationは1つ、save/replayのHookは2つ。さらにGuardとJSXで構成する。
- 元createShippingActionの選択範囲は9行、再送対応比較版の組み立ては10行、新Resource/Operationとsave/replay宣言は20行。ファイル全体では新application 42行。これらは機能量・共有支援コードの範囲が異なるので、差分を削減率とは扱わない。
- 同範囲のAST上のTSTypeAnnotationは1/1/14個。新しい14にはオブジェクト型のフィールド注釈も含むため、「14回注釈が必要」とは言えない。実際にはResourceの3つの受け渡しcontextを明示しており、型注釈の少なさで元Processに勝ったとは言えない。新しい接続に型アサーションやanyは使っていない。
- 業務側にResult↔Effect変換は0。adapterのvalue/resultOfの2箇所は以前のまま残り、削除していない。
- コアの既定実行器とEffect実行器の二重保守、互換Process経路、Resourceグラフ、通知・配送・Viewは残る。移行した配送demoと予算承認は互換Process経路を使わない。
- Processのnamed importファイル数は比較用baselineを追加したので31→32。利用者数や削除可能量を表す数字ではない。

### 隔離した仕様変更

「国際便の送料は2,000円以下、国内便の上限は従来どおり」を、一時ディレクトリの旧Process版と新Resource版へ実際に適用した。

両者とも`shipping/domain.ts`のacceptQuoteだけ、**1ファイル・1hunk**。新しい期待値は変更前には失敗し、変更後に旧Process/既定/Effectで成功するnegative controlを実行した。国内便2,500円は成功、国際便2,500円はShippingTooExpensiveで停止し保存しない。実行ループやResource宣言を変更する必要はなかった。

これは純粋関数の共有による利点であり、Effectによる改善の証明ではない。変更後コードは一時コピーにだけ存在し、リポジトリの業務ルールへは残していない。SHAと修正箇所は[測定データ](effect-shipping-measurements.json)に記録する。

## 測定方法と限界

`npm run measure:effect:shipping`で再現する。esbuildで先にNode向けESMへbundleし、プロセス内のperformance.nowで計測する。tsxやNodeプロセス起動を実行器の速度へ含めない。

- 同じshipment宣言・入力・MemoryShipping・Guard・イベント生成を使用。Effect側だけ実行器を変更。
- 3プロセスの独立した測定run。それぞれ30 sample、warmup100回、測定100回。engine順序はsampleごとに交代。
- 構築、各新Applicationの初回実行、warm実行。成功・業務失敗・receipt再送を分ける。
- 業務失敗は見積取得後のShippingTooExpensive。再送はreceiptをあらかじめ保存し、その確認だけを測る。
- 成功ごとの注文・receiptのリセットはタイマー外、Repositoryのcall記録は無効。ネットワーク・DBは使わない。メモリアダプターの処理は測定に含むので純粋なengineだけの時間ではない。
- 初回は「新Applicationでの最初」であり、module importやOSプロセスのcold startではない。warmのp95は各sample内100回の平均値を30個並べたp95で、個々のリクエストのp95ではない。
- bundleは同じアプリとメモリRepositoryをexportするブラウザ向けminified ESM。gzip容量も測る。既定実行器はEffect利用時もauthoringの依存としてbundleに残る。
- 他プロジェクトを含む共有マシンでの測定でCPU・GC・OSスケジューリングは完全には隔離していない。microbenchmarkから本番DBの応答時間やWorkers cold startを推測しない。

測定値と最終検証結果を以下へ追記する。

### Measured results

Node v26.12.0 / Apple M4 / macOS arm64; Effect 4.1.7; esbuild 0.28.2. Values are microseconds. Each cell shows the range of medians across three runs; parentheses show the range of sample p95s.

| Metric | Default | Effect |
| --- | ---: | ---: |
| construct_us | 4.14–5.38 (15.61–75.35) | 4.22–5.29 (15.01–16.38) |
| success_first_us | 88.92–106.19 (1596.25–3992.08) | 107.25–133.65 (462.71–836.17) |
| success_warm_us | 44.37–54.95 (112.05–229.36) | 38.02–46.55 (82.44–186.82) |
| failure_first_us | 24.71–28.40 (63.00–88.12) | 32.42–42.12 (253.67–625.67) |
| failure_warm_us | 24.27–28.38 (57.02–136.74) | 20.73–25.52 (52.81–69.09) |
| replay_first_us | 10.33–11.52 (26.33–62.83) | 14.27–16.29 (29.12–63.46) |
| replay_warm_us | 8.54–10.79 (20.71–29.13) | 12.66–13.66 (33.86–101.47) |

| Bundle | Minified bytes | Gzip bytes |
| --- | ---: | ---: |
| default | 42,731 | 13,724 |
| effect | 139,989 | 47,635 |

成功warmはEffect側がこの測定で小さかったが、失敗warmではrunごとに差が変わる。初回とreceipt確認はEffect側が大きい。絶対差は主に数μs〜数十μsであり、本番の優劣を決める根拠には不足する。全sampleのmin/max・中央値・p95・生値はJSONに保持した。

bundle増分は97,258 bytes（gzip 33,911 bytes）。この構成では実行時間の差より明確な配布コストがある。tree-shaking後も旧既定実行器が残るため、将来の単一実行器構成の容量とは異なる。

## 採用判断

**任意アダプターとして維持する。** 二つの業務で公開APIと業務の型を保ち、要求単位の中断とScopeを利用できた。一方、独自コード削減は0で、宣言や型注釈が減った証拠もない。純粋関数の仕様変更容易性は旧Processでも同じ。計測に普遍的な速度優位はなく、bundleは大きくなる。現段階で全利用者へEffectを必須にする根拠は不足する。

この判断はEffect全体の能力への評価ではなく、Koyukiが現在委譲する位相実行・中断・Scopeに対するもの。Resourceグラフや配送・Viewを引き続きコアで実行する構成なので、Effectへ基盤全体を統合した場合の効果は未検証。アダプターはprivateな開発成果として保持し、公開や安定API化は別の判断とする。

## 検証結果と未実施項目

- `npm run check`：成功。新Operationの入力・成功・エラーの完全一致型検査と、入力拒否のnegative controlを含む。
- `npm test`：**1386件成功**。
- `npm run test:effect:shipping`：**9件成功**。既定/Effectに同じ期待値を適用し、既存Processとの成功・失敗結果も比較した。
- `npm run test:effect:engine`：**29件成功**。既存SQLite共通契約・要求単位中断・Scope解放・保存後のreceipt回復を継続確認。
- `npm run test:effect:package`：**42件成功**。両tarballを別プロジェクトへ入れ、公開importのみで既存29・予算4・配送9を型検査・実行。TS7.0.2/6.0.3で配送を含むauthoring宣言の生成と生成宣言からの利用も成功。
- 同じ配布物試験内のブラウザ向けVM：配送のUS分岐・commit・receipt再送も成功。ソースのブラウザ向け検証`test:portable`・`test:effect:portable`も成功。
- `npm run demo:shipping`：JP/US/不正入力の3例が通常のTypeScript実装と結果一致。
- `npm run measure:effect:shipping`：3runの性能とbundle計測、隔離した仕様変更とnegative controlに成功。本体のdomain.ts/feature.tsに仕様変更の差分がないことを確認。
- `npm run check:package`：36個のコアJSは外部実行時importなし、公開宣言・Node型なしconsumer成功。
- `test:declarations`：47件、`test:model-template`：4件成功。inventory生成・整合検査、`git diff --check`も成功。

旧低レベルAPIの一部を丸ごと推論して宣言生成すると発生するTS2883は前回どおり残る。今回の成功は公開authoring業務宣言・adapterと、その生成宣言からの利用であり、旧低レベルAPI全体の宣言生成成功ではない。skipLibCheckや型アサーションによる回避はしていない。

実ブラウザ、本番Workers、配送の実DBアダプター、DBを含む性能計測、ネットワーク障害、ヒープ/メモリ使用量、module importを含むcold start、人間の使いやすさ、GitHub上のCIは未検証。ブラウザ向けVMを実ブラウザ検証と呼ばない。測定はsourceをesbuildでbundleした開発版で、配布物consumer検証とは別の検査である。

既存の未コミット変更と生成済み10ファイルは保持した。全変更は未コミット・未公開・未push。依存の追加や既定実行器の切替は行っていない。詳細ログは`/tmp/koyuki-shipping-*.log`、配布物consumerと仕様変更用一時ディレクトリは各ログに記録する。
