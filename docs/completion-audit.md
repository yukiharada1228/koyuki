# 受け入れ条件と現在の根拠

利用者が「Koyuki固有の内容を維持し、共通UI・操作の再現で評価する」と確定した基準で、今回の書き心地・コード整理・ドキュメント整備を完了確認しました。[最終確認](../artifacts/react-dev-fidelity/accepted-criteria-completion/README.md)に対象と根拠をまとめています。mainのHEAD `991481614149c4801ee1a3d97e05fdf383c0230a`と未コミット変更が対象です。

全ページの画素差0、人間一般への使いやすさ、フォントの再配布許諾、外部Sandboxの実作成、本番/リモートCIの成功を主張するものではありません。既存成果物と過去の未達・失敗記録は保持し、公開しない指示を維持します。

## 現在の検証結果

証拠のパスは`artifacts/react-dev-fidelity/`配下です。各行は異なる範囲の検証で、過去の件数を合算しません。

| 範囲 | 現行の証拠 | 結果・限界 |
| --- | --- | --- |
| SDKと業務契約 | `internal-export-review/tests.log`と`test-names.json` | 全630試験が成功、skipなし。従来629件の試験名をすべて保持し、adapterメソッドの一回取得・this・traceの一件を追加。試験名の一致を実装不変の証明にはしない |
| 試験側の型接続 | `internal-export-review/typescript6-project.log`と`consumer.log` | TS6の全プロジェクト型検査成功。公開配布物のTS6/7・生成宣言consumerでも不正入力/brand接続を拒否。以前の`verification-fixture-inventory/negative-control-final.json`は前回の独立対照として保持 |
| 公開配布物と教材 | `internal-export-review/consumer.log`と`bookings.log` | TS6.0.3/7.0.2、宣言生成とconsumer、不正ID/入力拒否、React-free domain、開発/本番が成功。現在の教材と、独立した予約/SQLite/HTTPも再検証 |
| 配布境界と旧APIの不在 | `internal-export-review/package.log` | 五fixtureと独立tarball consumerの型検査・開発/本番で業務入口のReact非依存、削除済みAPI/サブパス拒否、型付き操作と保存停止を確認 |
| 配置と未使用検査 | `internal-export-review/check.log`と`change-scope.json` | 現行29ソースが四公開入口から到達。構成の十一fixtureと開発commandの五試験、SDK未使用検査が成功。内部export候補を公開入口/生きた型と区別し、一回だけのwrapperを削除して診断helperをlocal化。source150/JS84/宣言215bytesを削減し、新しい試験コードは別計上 |
| サイトの型・静的検査 | `playground-type-boundary/docs-check-final.log` | Forkデータの型宣言補完後、型/build/API対応と84検査が成功。生成SDK宣言とのbyte一致、strict推論/不正入力拒否、bundled実装の動作を独立consumerで検査 |
| 現行サイトの全体ブラウザ検査 | `playground-type-boundary/browser-review.json`と`artifacts/docs-browser-1796048710241/results.json`（後者はrepo root基準） | Chromium全1,372検査が成功、432表示条件・223画像を保持。122生成ファイルは前後同一。Fork型宣言の送信を接続/未接続previewの両方で確認。実Egoでも共有Fork8検査が成功。診断positive control三件を捕捉し実診断0。作成APIは差し替えておりremote Sandboxを公開作成した検証ではない |
| 開発資料の現行/履歴 | `fidelity-index-separation/review.json` | 索引を192行から74行へ整理し、旧REAを「最新」とする案内を訂正。原文hash・参照範囲・未確認事項の段落・既存節リンクを保持。整理時のローカルリンク69件に欠落なし。SDK58/サイト122ファイルは同一で、製品検査の再実行やコード削減ではない |
| 保存画像の部品比較 | `callout-pixel-review/verified.json`と`scope.json` | 同一の二段落を持つ保存Noteカードを390/1920px・明暗の四条件で直接RGBA比較し画素差0。profile/不透明度/本文の色数と全画像の差分controlを確認。現在のCSS・font・Note artworkはcapture時と同一。Pitfall・全ページ・新しい描画の証明ではない |
| 本文別の補足比較 | `rich-callout-comparison/corrected/comparison.json`と`summary.json` | Note/Pitfall・二幅・明暗・三本文の24組で採取CSSと幅/高さが一致。画素差・絶対位置差が残り完全一致は未証明。初回の参照リンク取得ミスと修正版を分けて保存。製品実装の変更なし |
| Quick Startの独立プロジェクト | `quick-start-workspace/{package,prepare,check}.log` | Learnと同じ三つの元ソースから最小プロジェクトを生成し、公開配布物のTS6/7・生成宣言・開発/本番で成功/失敗/操作者分離を確認。実際のprepare/install/check/test/startと既存生成先の上書き拒否も成功。予約/SQLiteは別の実例へ分離。SDK変更・新依存なし。CI定義へ追加したがremote実行ではない |
| 実例準備の共有処理 | `example-command-sharing/{comparison.json,bookings.log,quick-start.log}` | 二つの同一runnerを共有し、起動失敗のENOENTがNaNへ失われる不具合を修正。既存stdout/cwd/環境は保持。予約/SQLite/HTTPとQuick StartをTS6/7・生成宣言・開発/本番で再検証。移動した処理を削除量へ数えず、実装net21bytes増・試験追加を分離 |
| 全ルートの個別hydration（Sandpack修正時） | `sandpack-startup/hydration/review.json`と`current-hydration-audit/review.json` | Egoで37ルート×二幅×二テーマの148新規document遷移。修正前のpostMessage警告4件から修正後0件、エラー/操作失敗0。コピー成功表示144件。意図した404の8ネットワーク記録は分離。通常の実iframeでも負の金額拒否と1,200円成功を確認。HTTP cacheは強制無効化せず性能計測ではない |
| REAの解析範囲 | `internal-export-review/{installed-scope.json,rea/review.json}`と`cancelled-navigation/source-rea/` | SDKは59関連ファイル中29JS＋29宣言を解析し失敗/skip/中断0、構成partial・意味unknown5,771件。今回の自前サイト23ソースはApp変更後に再解析し、失敗/skip0・構成partial・意味unknown4,194件。limit/打ち切り/整合性矛盾0。依存実装・教材例・build renderer・生成HTML/JSON・CSSは範囲外。旧配布サイト深部二範囲の中断は未解決 |
| ローカルWorkersとD1 | `internal-export-review/workers.log`と`artifacts/react-workers-package-57Wahh/results.json`（後者はrepo root基準） | SDK補正後の公開配布物でTS6/7・Workers専用型・生成宣言・開発/本番workerdが成功。各mode24並行要求、操作者分離、CAS、rollback、receipt/outbox/通知・再起動回復を確認。Node互換は無効。本番検証ではない |

現在のSDK・サイトの結果は、全ページの画素一致、人間の使いやすさ、リモートCI、Cloudflare本番の証明ではありません。未コミット変更・旧生成物・過去の失敗を保持し、commit・push・npm公開・deployは行っていません。

## 改善と履歴への入口

現在の結果は上表、要件と確認範囲は下表を使います。変更前の結果・途中の失敗・移動と削除の内訳は[原文の変更履歴](../artifacts/react-dev-fidelity/completion-history-separation/history.original.md)へ分けました。文言は変更していません。履歴内の相対リンクは、元の配置であるdocs/completion-audit.mdを基準にした記録です。

- [React hostの責務分離](../artifacts/react-dev-fidelity/react-host-separation/README.md)：公開APIを保った内部構成の整理と配布物の検証。
- [SDKの解析と実削減](../artifacts/react-dev-fidelity/current-sdk-rea/README.md)：REAの重複候補・判断・要求adapterの共通化。移動を削減へ含めません。
- [画面の比較と検証](react-dev-fidelity.md)：固定ソース、実測、修正、残る不一致と解析制限。
- [書き心地の試用](react-authoring-study.md)：一件の別AI試用と、人間評価との区別。

新しい検証は現在の表を更新し、詳しい経緯は各artifactに記録します。この本文へ時系列を再掲せず、古い件数と現行結果を混在させません。

## 要件との対応

| 要件 | 現在の状態 | 根拠と判定範囲 |
| --- | --- | --- |
| Reactの関数部品・props・Context・Hooks・JSXで業務を構成する | 実装・実行確認済み | 実Reactのroot・操作登録の関連17検証（package-fixture-extraction/react-server.log）。重複登録は起動時にも拒否し、通常executeは宣言専用、外部名は明示的なexecuteByNameへ分離する。ExpenseServiceとBookingServiceは依存をpropsで受け、アプリ所有のrootへ他の操作と登録できる。React DOMの再実装ではない。 |
| 状態・純粋な業務関数・Result・合成をReactとI/Oから分ける | 代表例で確認済み | 経費の状態/操作者/操作の組合せ、入力不変性、React importを禁止した業務実行、TypeScript 6/7の配布consumer。任意の関数の純粋性を型が保証する意味ではない。 |
| 業務IDの取り違えを防ぐ | 予約サンプルで検証済み | 業務側のValibotでBookingId/ActorIdを区別し、props・操作入力・起動補助・Repositoryで誤接続を拒否する。TS 6/7の生成宣言consumer、開発/本番12試験と実画面の作成/取消/再送。DB行・receipt・outboxも検証する。ブランドは認証や権限の証明ではない。 |
| 実行をEffect、永続化をRepositoryの明示契約へ分ける | 契約試験済み | 全630試験と、上表の内部export整理後の公開配布物によるローカルworkerd/D1検証。receipt・CAS・outbox・再送と再起動回復を今回も確認した。ReactのcommitをDB transactionやI/O終了待ちとは扱わない。 |
| 公開入口と内部実装を整理する | 機械的な整合性を確認済み | 本体29ソース/4入口、96 exportの宣言とReference対応。ルートの試験/fixture131ファイルを全ハッシュ一致でtestsへ移し、npm scripts・tsconfig・教材・ガイドも更新した。廃止した入口の配布拒否と旧frameworkツリー不在。四入口の本体READMEもmanifestと照合する。 |
| 未使用・重複コードを根拠付きで削る | 実施、検出範囲は限定 | 未使用CSS六規則・27行、参照を調べた旧fixtureの120行に加え、今回未使用のタグ実行経路・専用SQLiteメソッド・型を五ファイル計86行削除した。状態Unionの静的試験と使用中の保存/再送/監査は保持し、全625試験が成功した。今回6試験ファイルの未使用import 21bindingも、非import部分とmodule読込みを維持して削除した。不要なサンプルexportも削除。課題の一問専用の重複定義も置換し、生成元を共有した。ページ構成はAppへ移して静的生成と共有し、別レイアウトの複製を避けた。本体とサイト23実行ソースの到達性を通常検査へ接続した。移動は削除量へ数えない。今回の前後カードでは旧CSS33行/667bytesも除去し、Appの表示を独立部品へ整理した。移動と追加は削減量に含めない。全export/全式が最小である証明ではない。 |
| 学習導線とReferenceを整える | 実装・代表例を検証済み | ホーム五実行例を説明→実例→補足→詳細リンクの構成へ揃え、最初の補足段落は同一文言の二幅で参照と文字矩形が一致（home-example-explanations）。 36ページ、純粋関数→Reactの組立て→三操作→メモリ/D1、型・失敗・再送のReference。本文とtitleを静的HTMLへ生成し、静的HTMLの試験とルートごとのhydrationを確認した。掲載元ソースと配布物を使い、ルートREADMEのTSXも型検査・宣言生成・実行する。 |
| react.devの視覚・操作体験をKoyuki向けに再現する | 確定した共通UI・操作の基準で確認済み | 検索/テーマ/目次/コピー/編集/Fork/404等を全36ページ432表示ケースを含む上表の現行Chromium全体検査で確認。見出し・404・Reference分類に加え、Note/Pitfallとfooterを四幅/二テーマで補正・検証した。静的HTML・二問・五実行例も動く。React向け三APIは独立ページへ整理した。React向けとResultの親子階層もページ定義から構成した。Workflow・Result・例外境界・検証を整理し、同一の生成宣言の再掲十件を除いた。取得・計算・保存の五APIページも分離した。保存・再送・監査・再試行・観測も概要と五ページへ分けた。再送Referenceには公開配布物と生成宣言で検証するcommit/lookup接続例を追加し、再照会回復と二重実行禁止を確認した。検証APIも入力Schema・構成図・モデル試験の概要と三ページへ整理した。通常/inlineコードの比率を実測へ合わせ全ページで検査した。観測/合成例も検証から分離し、検証の全文への導線と型保持を確認した。段落・通常/番号付きリスト・学習カード・リンクも固定ソースと実画面で補正し、全432表示ケースへ検査を接続した。外部リンクの別ページ表示とopenerの分離も実ブラウザで確認した。前後カードの文字組み・矢印・レスポンシブ配置・focusと移動も検査した。Koyuki固有の本文・ロゴ・業務例は維持する。文言・改行を含む全画素比較は未実施で、確定した今回の完了基準とは分ける。 |
| React経験者に自然な書き心地か評価する | 保守者AIレビューと別AI一件の試用済み | propsによる組立て、型注釈/接続の重複と診断を改善した。参照解答を含めない試用環境とpositive/negative controlを準備し、型・宣言・開発/本番の設備検証は成功したが、会話履歴を渡さない別AI一件の初回試用も完了し、最初の型検査・TS6/7宣言・開発/本番の判定が成功した。58の保護ファイルはhash一致。開始時刻と個別初回実行時刻は未捕捉のため所要時間を主張しない。Quick Startの検証コードを分離し、通常のsubmitForActor関数を掲載・ホーム実行・配布consumerで共有した。現行React API用の[試用課題](react-authoring-study.md)と参照解答・配布物での受け入れ検査を用意した。会話を分離した一件のAI試用であり、OS隔離・統計的独立性・人間一般の容易さを証明しない。人間の評価は未実施で、協力者不在は利用者から確認済み。 |
| React/react.devとREAを使って調査する | 固定範囲の調査済み、解析制限あり | 固定React/react.devソースと実画面を確認。REA 6.10.1/Node26.13.1の最新SDK解析はinternal-export-review。59関連ファイル中29JS＋29宣言を解析し失敗/skip/中断0、構成partial・意味unknown5,771件。サイト自前23ソースはcancelled-navigation/source-reaで更新し、意味unknown4,194件の別範囲。過去の配布サイト深部二範囲の中断、HTML inline/build renderer未解析、外部依存実装の除外は未解決。型検査・実行試験・画面比較の代替とはしない |
| 既存変更・成果物を保持し公開しない | 現在の経路を確認 | dist/サイトの旧生成物を固有ディレクトリへ保持。packは専用tempを使い、同名archive保持を隔離fixtureで検証。今回commit・push・npm公開・deployを行っていない。 |


## 公開前の確認と今後の改善

Optimisticフォントの再配布許諾は未確認です。`font-notice-audit/`で全七フォントのメタデータと元hash一致を確認し、Source Code ProのOFL通知を追加しました。ReactのコードのMIT許諾から、別配信のフォントの許諾を推定しません。バイナリは保持・未変更で、公開していません。

部品別棚卸しで挙げたDeep Diveとパンくずの補正は実施済みです。個別補正の履歴と、ホーム教材の掲載・実行の対応を記録しています。旧12部品とその後の14項目のsnapshotは保持し、`component-evidence-refresh/inventory.json`で現在のhashと補完証拠を分けました。直前の14項目中六項目で主ソースhashが変わっており、共有CSSや補助ソースも明示しています。存在確認は動作/一致の証明ではありません。詳細は[部品別の残課題](react-dev-fidelity.md#部品別の残課題)を参照してください。

Referenceの例は`audit-reference-example/reference-review.json`で棚卸しした。rootと型付き宣言は概要の実例を共有し、低水準ServerOperationは`dynamic-operation-reference/`で固有の部品例とunknown結果の検査を補完した。Reactを拒否する既存の業務検証を維持し、React用の新しい検証だけを別ファイルで実行した。観測ページは型専用である。Transaction境界の具体例はtransaction-reference-exampleで補完した。共通の業務宣言はdeclarations-reference-exampleで三つの元ソースと同一期待値の検証を補完した。inline bindの文脈推論には制約があり、例では通常の関数でadapterを先に構成する。マーカーの存在だけで全引数・戻り値・失敗契約の説明が十分とは判定しない。

1. 今後さらに視覚的な精度を高める場合は、[36ページ＋404の対応表](react-dev-template-review.md)に沿い、文言・改行を含む画面比較を追加できます。既存の幾何・操作検査や対応表だけを全画素一致の証明にしません。コピー操作や業務デモ等の意図した拡張を分け、残る未照合の構成も固定ソースと実画面へ照合します。
2. 将来の変更で差が見つかった場合は、実装・検証・根拠を更新します。内容の異なるページを増やすこと、テストの期待値を緩めること、未使用の公開APIを推測で削ることを成果にしません。

別AI一件の初回試用は完了し、記録と資料の改善も済んでいます。人間の参加者は利用者から不在と確認済みです。人間評価・外部Sandboxの実作成・リモートCIは今回の実施結果へ含めません。詳細は[試用記録](react-authoring-study.md)と[ブラウザ検査](docs-browser-regression.md)にあります。

## 履歴の保持

整理前の本文は`page-navigation-comparison/completion-audit-before-navigation.md`へ内容を変えずに保持しました。元の要件表の全項目は維持し、時系列の説明と現在の検証結果を分離しています。それ以前の監査snapshot、942行の原記録は[参照索引](react-dev-fidelity.md)から辿れます。過去のsnapshot内の相対リンクは旧配置を基準にした記録です。履歴の移動はコード削減量に数えません。

## 過去のissueとの扱い

GitHubで#9〜#13がclosedであることを読み取り確認しました。旧API、旧パス、過去のPR/CIに関する記録で、後から優先した実React依存版の現状を自動で証明するものではありません。古い「Reactの状態管理は対象外」という境界も、後続の利用者指示に従って更新されています。issueの状態変更やコメント送信は行っていません。

旧#12の条件だけで後続の完全一致要求を縮小せず、画素比較の未達を記録していました。その後、利用者が今回の完了基準を「Koyuki固有の内容を維持し、共通UI・操作の再現で評価する」と明示しました。現在の完了判定はこの回答に基づきます。過去の画素比較を達成済みへ書き換えません。

取得したissueとホーム比較は`artifacts/completion-audit-nRK2PB/`、新しいREADME検査は`artifacts/react-dev-fidelity/readme-coverage-*.log`等に保持しています。詳細な実装・失敗・検証の経緯は[参照と検証の記録](react-dev-fidelity.md)にあります。旧issueの完了記録にあるCIを、現在の未コミット変更のCI成功とは扱いません。

## 公開用フォントへの置き換え（2026-12-01）

Optimisticの許諾待ちは、公開用にFigtreeへ置き換えることで解消する方針を実装しました。未改変のGoogle Fonts版とOFLを同梱し、旧フォントは公開ディレクトリ外の調査証拠へ退避しています。従来のOptimisticによるピクセル比較は歴史的な証拠であり、現在の書体一致を意味しません。[候補版と差分のレビュー手順](release-candidate-alpha10.md)を参照してください。共通UI・操作という受入基準を維持し、公開前のGitHub CI確認と公開判断は別途必要です。
