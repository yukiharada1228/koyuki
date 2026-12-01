# alpha.11候補：導入と内部capture

公開済みは0.1.0-alpha.10。このcheckoutは0.1.0-alpha.11候補で、npm公開・push・デプロイは行っていない。alpha.10の公開READMEは変更できないので、修正は次の公開版に含まれる。

## 導入

READMEはnpmでalpha.10とReactをインストールする最小例を先頭に置いた。Node.js 26以上、tsconfig、型検査・実行コマンドを明記し、SDK開発用のcheckout/tarball手順と分離した。ドキュメントサイトの公開URLは仮定せず、既存コミットのGitHub資料へリンクした。GitHub画面の一時的な503はrawの同じコミットの資料でも確認し、失敗ログを保持する。

## 公開契約（候補版）

```ts
const report = await replay.runDetailed(input, {
  includeNested: true,
  input: (_value, step) => step,
  result: result => result.ok ? 'ok' : 'error',
});
```

- `WorkflowCapture.includeNested?: true`は対応するKoyukiのProcess・Actionの内部へ選択を伝播する。任意の関数を解析する機能ではない。
- `withReplay(...).runDetailed(input, capture)`は型付きの`observations`と`observationErrors`を通常のReplayReportへ追加する。入力・成功・業務エラー型を維持する。
- capture引数なしの既存runDetailed(input)とrun(input)は維持する。captureにincludeNestedがなければ従来の不透明な境界を保つ。alpha.10で内部選択値が外へ伝播しないことは、当時の仕様の制約として記録する。
- cached receiptではattemptはnull。snapshotとreceipt照会の観測だけを残し、未実行ルールの値を作らない。
- 応答不明からreceiptで回復した場合、最終resultと実際に失敗したattemptを別々に保持する。
- recorderは要求単位。同じApplication/宣言を並行実行しても選択値を共有しない。
- 選択関数は同期のデータ投影。throwやnative Promise等の不正値はobservationErrorsへ記録し、業務結果・保存を変更しない。任意のthenable等を安全に実行する契約ではない。
- 観測のための業務再評価はない。既存Effect評価と観測機構を使い、独自ランナー・共有registryは追加していない。

## 移行と比較

alpha.10の固定fixtureと独立プロジェクトは保持した。改善版は`scripts/fixtures/booking-alpha11-study/`と、ローカルtarballをインストールする別consumerへ分離した。

`node scripts/test-booking-alpha11-study.mjs`で候補版の型検査・宣言生成・実行を再現できる。業務関数、JSX・Context・カスタムHook、Repositoryの取得・認可・CAS・原子保存・通知は同じ役割を保つ。

改善版use-caseは、手動selected配列、capture専用decision adapter、run/runDetailed橋渡しを削除し、内側の`process<Loaded>().through(bookingWorkflow)`と一回のcapture指定に置き換えた。

| 対象 | alpha.10 | alpha.11候補 |
|---|---:|---:|
| use-case.tsの行数 | 32 | 27 |
| use-case.tsのUTF-8バイト | 2232 | 1642 |

SDKの対象6ファイルは合計20行・1098バイトの純増。独自実行器の削除量ではなく、既存機構への伝播と型付きoverloadの追加である。fixtureの他のファイルは比較用コピーであり、削減に数えていない。詳細は`artifacts/alpha11-capture/comparison.json`。

破壊的変更は意図していない。既存利用者は変更不要。alpha.10のselectedを読む独自ラッパーを廃止する場合は、`observations`の各項目の`input`・`result`を読むよう移行する。観測対象が増えるのは明示的なincludeNested指定時だけである。

## 検証と限界

検証ログは`artifacts/alpha11-capture/`、独立consumerは`artifacts/booking-alpha11-consumer-*/consumer/`へ保持する。

- 型検査、全体テスト、公開パッケージ・React入口検査。
- TS6/7で予約consumerと掲載コードの検査、宣言生成、生成宣言だけのclient、development/production実行。
- 同じ予約業務の作成・変更・取消、認可、並行要求分離、再送・入力不一致・同時重複、SQLite CAS、receipt失敗rollback、応答不明と再接続回復、通知失敗・ack後の再送を検証。
- 内部trace/capture、失敗停止、例外の保持、captureの失敗、並行capture、Actionの内部観測を追加試験。
- browser向けbundleのNode VM実行とローカルworkerd/D1、Workers専用型。Node VMは実ブラウザの検証ではない。
- READMEの正確なコードを公開alpha.10からも型検査・実行し、資料リンクを検査。Reference inventoryとサイト検査。

現行Process/Replayに要求単位のAbortSignalやScopeを公開するAPIはない。その保証を新設・実証したとは扱わない。既存retryの実行前中断・待機中断・非協調I/O完了待機と成功保持の試験、React cleanupの検証は維持する。内部StageObserverのlive分岐は保っているが、今回利用者向けのライブ購読APIを追加したわけではない。内部Effect段階ではScope中断による解放、遅延I/O完了からの完了通知抑制、解放失敗の保持を試験した。これはProcess/Replayに存在しない公開中断APIの保証を意味しない。

DBの原子性はRepository/DBの実装責務。通知はexactly-onceを保証せず、受信側でevent.idを重複排除する。SQLite試験は実プロセスクラッシュ・分散DB・本番運用の証明ではない。初回実装時は実ブラウザ、リモートWorkers、GitHub CIは未実施だった。実ブラウザの追検証結果は以下に記録する。評価はAIによるもので、人間の初見評価ではない。

alpha.10保持確認はtop-levelファイルのSHA-256比較であり、SQLiteを含む再帰的なhash比較ではない。既存DB・稼働中の利用者サーバーは操作していない。

### 初回実装時の実行結果（レビュー修正前）

| 検査 | 結果・証拠 |
|---|---|
| SDK型検査・repository検査 | 成功：check-final2.log |
| 全体テスト | 639件成功、skip 0：full-tests-final2.log |
| TS6でのSDK型検査 | 成功：root-ts6-final.log |
| 配布パッケージ・React入口 | 成功：package.log、react-server.log |
| README・教材のTS6/7、宣言consumer・dev/prod | 成功：docs-examples.log |
| 公開alpha.10でのREADMEコード・10資料リンク | 成功：readme-public-source-check.log。先行503は別ログへ保持 |
| Reference inventory・サイト86試験 | 成功：inventory.log、docs-check.log |
| browser bundleのVM実行 | 成功：browser-vm.json。実ブラウザではない |
| Workers専用型・local workerd/D1・並行24要求 | 成功：workers.log、artifacts/react-workers-package-3Flh2a/ |
| 新旧予約consumer比較 | 成功：consumer-declarations.log、comparison.json。16契約をTS6/7各dev/prodで検証 |
| alpha.10 top-level保持 | 成功：preservation-final.log |
| tracked/untracked差分 | 成功：diff-check.log |

上のログ名は、特記しない限り`artifacts/alpha11-capture/`配下。この初回記録の時点では実ブラウザ・remote Workers・GitHub CI・npm公開は未実施。

## 公開前レビュー（完了）

### 発見と修正

- 型として正しい`includeNested` getterでもthrowでき、以前の実装ではrecorder作成がrejectして業務実行を止めた。`tests/replay-capture.test.ts`で再現し、`artifacts/alpha11-review/getter-before.log`へ失敗を保持した。
- 設定読み取りを観測の失敗として隔離した。エラーは`capture.configuration` / `input` / `CaptureFailed`に記録し、nested伝播なしで業務を続ける。既存の同期選択関数の失敗契約と同じく、コミット結果を変更しない。
- Replay overloadのReturnType・Parametersは従来のcaptureなし契約を維持すること、capture付き呼び出しの投影型、業務成功型を明示的に型検査した。
- browser検証スクリプトは特定の過去consumerログを読む方式から、consumerパスを明示する方式へ変更した。保存するbundle・ページ・package版・SHA-256・動的loopback URLを出力する。個人環境の絶対パスを持っていた保持検証にも引数を設けた。
- candidate runnerは新しいconsumerのmanifest・lockfile・tarball情報を保存する。fixtureにはalpha.10のlockfileをコピーせず、候補tarballから生成する。ブラウザ検証コードもconsumer内でTS6/7検査・宣言生成する。

### 実ブラウザの一次検証

`artifacts/alpha11-browser-tAyHZT/`にページ・bundle・build.json・result.json・screenshot.pngを保存した。ego-browserでボタンを操作し、Chrome 156.0.0.0（UA）で5項目が成功した。

- 内部ルールtrace/captureと初回の一回だけの保存
- receipt再送でattempt=null、未実行ルールの観測値なし
- 並行要求の操作者・入力・保存先・選択値の分離
- throw/native Promiseによる選択失敗後もコミットを保持
- page error・console.error・unhandled rejectionが0件

この一次検証はgetter修正前の候補に対するもの。この時点では公開判断を保留した。修正後の最終検証は下記で完了した。一次結果のdecisions=4は初回とcapture失敗3要求の合計で、初回の二重実行を表すものではない。最終ページでは初回カウンターと全要求合計を分ける。

### 現在の再検証

- `artifacts/alpha11-review/full-tests-fixed.log`：641テスト成功、skip 0。
- `check-fixed.log` / `root-ts6-fixed.log`：SDK型検査・TS6成功。
- `consumer-final2.log`：公開importの候補consumer、TS6/7・宣言consumer・dev/prod・16業務契約成功。実体は`artifacts/booking-alpha11-consumer-jqUszV/consumer/`。
- `workers-fixed.log`：修正後のローカルworkerd/D1・Workers専用型成功。consumerは`artifacts/react-workers-package-HiTmRe/`。
- `readme.log`：公開alpha.10のREADMEコード・10リンク成功。
- `preservation-final.log`：alpha.10 top-levelファイルを変更していないことを再確認。

旧結果は上書きせず、レビュー段階のログを`artifacts/alpha11-review/`へ分離した。最終資料・掲載コード・tracked/untracked差分検査は成功（docs-final.log、docs-examples-final.log、diff-check.log）。実ブラウザ最終再検証も下記のとおり成功。GitHub CI・remote Workers・公開は未実施。

### コミット対象の案（未実行）

1. `test: record published alpha.10 booking study`
   - 以前からの`docs/booking-alpha10-study.md`、`docs/react-authoring-study.md`の差分、`scripts/fixtures/booking-alpha10-study/`、`scripts/test-booking-alpha10-study.mjs`。
   - alpha.10での観測制約と固定fixtureを、alpha.11実装変更と分けて記録する。
2. `feat: capture nested operations through replay boundaries`
   - SDK対象6ファイル、`tests/replay-capture.test.ts`、README、package.json/package-lock.json、Referenceとinventory、`docs/alpha11-capture.md`。
   - `scripts/fixtures/booking-alpha11-study/`、`scripts/fixtures/alpha11-browser.ts`、`scripts/test-booking-alpha11-study.mjs`、`scripts/verify-alpha11-{browser,evidence,readme}.mjs`。
   - source・型・fixture・Referenceの対応を同じコミットで保つ。

生成artifact・SQLite・node_modulesをコミット対象に含めない。現在までcommit・push・npm公開は行っていない。最終のgit statusを再確認してからステージ対象を選ぶ。

最終ブラウザ候補は`artifacts/alpha11-browser-wpqBNq/`、公開import元は`artifacts/booking-alpha11-consumer-jqUszV/consumer/`。ローカル検証サーバーの状態・URLは`artifacts/alpha11-review/browser-final-server.log`に記録する。再開時は実際の生存と応答を確認し、同じ処理を無条件で再起動しない。

## 最終判定

**ローカルの受け入れ条件はすべて成功し、レビューで確認した範囲にalpha.11候補の公開を妨げる未解決問題はない。** 次の工程として、上記のコミット分割案に沿った変更確定とGitHub CIを推奨する。これはnpm公開の実施・承認や本番運用の保証を意味しない。

### 修正後の実ブラウザ結果

- `artifacts/alpha11-browser-wpqBNq/result.json`：status=passed、6項目成功、errors=[]。
- Chrome 156.0.0.0（ego-browserのUA）、初回saves=1・decisions=1。
- 内部trace/capture、一回だけの保存、receipt再送、並行要求分離、throw/native Promiseによる選択失敗、設定getterの失敗隔離を確認した。
- `screenshot.png`を実際に表示して成功結果を確認した。ページ・bundle・package版とSHA-256は同じディレクトリに保持した。
- 一次候補と最終候補の結果は分けて保持し、失敗ログも削除していない。

### 互換性と残る制約

今回のAPIは追加であり、includeNested未指定の境界、captureなしのrun/runDetailed、legacy ReturnType/Parametersを維持する。選択値は引き続きunknownからの明示的な同期投影である。任意の不透明な関数の内部を解析しない。getter失敗時は内部伝播を無効にして設定エラーを報告する。

Process/Replayに公開中断・Scope APIを追加しておらず、内部Effectの中断・解放試験をその公開保証と混同しない。DBの原子性・CAS・receipt・outboxはRepositoryの契約であり、通知先のevent.id重複排除は必要。人間の初見評価・複数ブラウザでの互換性・リモートWorkers・GitHub CIは未実施。

SDK・Referenceの意味を変える未完了作業はない。現在のdistと検証consumer内の配布物58ファイルが一致し、Workflow宣言へ新しい内部観測能力が漏れていないことを確認した（`artifacts/alpha11-review/completion-audit.json`）。

commit、push、npm公開、デプロイは行っていない。既存alpha.10の外部サーバー・実DBには操作していない。検証用に自分で起動したloopbackサーバーだけを終了した。
