# React/react.devの参照と検証記録

利用者向けの説明は[ドキュメントサイト](../website/README.md)、要件ごとの達成状況は[受け入れ監査](completion-audit.md)を参照してください。この資料は参照元・実装判断・検証証拠への索引です。未公開alpha.10を対象とし、全ページの画素一致は未証明です。

利用者が確定した完了基準は、Koyuki固有の内容を保った共通UI・操作の再現です。[最終確認](../artifacts/react-dev-fidelity/accepted-criteria-completion/README.md)で今回の完了と制約を分けています。以下の画素比較や未証明の記録は残し、全ページの画素差0を達成したとは扱いません。

## 参照元と採用範囲

React/react.devの取得済みソースは`artifacts/react-reference/`に保持しています。react.devの固定commitは`15653c0f9b95d6c4845e614e5bcc94c7ee2128f6`です。実サイトの配信commitが同じだとは仮定しません。

- Reactの公開入口と責務分離を参考に、本体は`packages/koyuki/src/`、試験は`tests/`、教材は`website/`へ整理しました。巨大なmonorepoの構成そのものはコピーしません。
- 実Reactがコンポーネント・props・Context・Hooksと再描画を扱い、Koyukiは業務宣言をEffectへ接続します。React DOMやreconciliationを独自に再実装しません。
- react.devの学習導線、Referenceの親子階層、コード表示、検索、目次、テーマなどをKoyukiの内容へ適用します。[全36ページと404の対応表](react-dev-template-review.md)に比較範囲を記録しています。
- upstream由来のフォント・utility artworkとTOCの参照には[ライセンスと帰属](../website/licenses/README.md)を保持します。Koyukiのブランド・本文・業務APIは別です。

React本体の固定commitは`edae846a9a17442c00429f2b15375afbfa0376c9`です。参照ソースと、検証したnpm配布物の版は区別します。

## 現行の証拠

実行した検査・対象配布物・未完了事項は、[受け入れ監査](completion-audit.md#現在の検証結果)へ集約します。過去の件数を合算せず、SDK・公開配布物・Workers・サイトの結果を分けて確認してください。

- [書き心地の試用](react-authoring-study.md)：参照解答、別AI一件の初回試用、資料の改善。人間評価や正確な所要時間の測定ではありません。
- [ブラウザ回帰検査](docs-browser-regression.md)：起動手順、操作、現在の全体結果への入口。参照サイトとの全画素比較ではありません。
- [全36ページと404の対応](react-dev-template-review.md)：比較対象と構成の役割。同じAPI・文言を提供する意味ではありません。

以下は個別変更の記録への入口です。各記録の成功件数は当時の条件に属し、現在の全体結果の代わりにはしません。

| 対象 | 記録 | 判定範囲 |
| --- | --- | --- |
| 本体の内部処理 | [内部exportの整理](../artifacts/react-dev-fidelity/internal-export-review/README.md) | 公開入口を保った中継関数の削除、メソッド一回取得とreceiverの検証 |
| 最初の実行とReference | [Quick Start](../artifacts/react-dev-fidelity/quick-start-workspace/README.md)・[動的登録の例](../artifacts/react-dev-fidelity/dynamic-operation-reference/README.md) | 掲載元ソースと公開配布物の接続。低水準の名前呼出しと型付き操作を区別 |
| ホーム | [共通枠](../artifacts/react-dev-fidelity/controlled-home-workbench/README.md)・[結果カード](../artifacts/react-dev-fidelity/home-preview-panels/README.md)・[見出し](../artifacts/react-dev-fidelity/home-heading-copy/README.md) | 制御した内容の矩形、実例の出力、日本語の語句。ホーム全体の画素一致ではない |
| ヘッダーと前後移動 | [ヘッダー](../artifacts/react-dev-fidelity/header-wide-layout/README.md)・[前後カード](../artifacts/react-dev-fidelity/pagination-container-comparison/README.md) | 親レイアウトと境界幅。独自リンク数・重なり回避の差を分ける |
| 本文・表・コード | [本文](../artifacts/react-dev-fidelity/prose-comparison/review.json)・[表](../artifacts/react-dev-fidelity/table-comparison/review.json)・[コード](../artifacts/react-dev-fidelity/readonly-code-comparison/review.json) | 固定ソースと選択条件の比較。コピーUIはKoyukiの拡張 |
| 検索 | [画面比較](../artifacts/react-dev-fidelity/search-surface-comparison/README.md) | panel・行・文脈・操作。検索順位がAlgoliaと同じという証明ではない |
| 補足と開閉 | [Deep Dive](../artifacts/react-dev-fidelity/deep-dive-surface/README.md)・[Note／Pitfall](../artifacts/react-dev-fidelity/callout-content-comparison/README.md)・[Noteの画素比較](../artifacts/react-dev-fidelity/callout-pixel-review/README.md) | 制御した二段落。保存Noteの四条件は画素差0。任意本文・Pitfallの画素一致ではない |
| previewの起動とhydration | [Sandpack](../artifacts/react-dev-fidelity/sandpack-startup/README.md) | channel待機、未接続時のFork、診断と実行。任意のネットワーク条件ではない |

新しい検証件数は受け入れ監査を更新し、個別比較の詳細はartifactへ記録します。この索引へ時系列の段落を追加せず、既存の項目と参照先を更新してください。

## REAの使用と限界

REA 6.10.1／Node26.13.1の解析は、対象ごとに区別します。現在の配布物・自前サイトソース・依存込みの過去のbundleを、一つの解析として扱いません。

- SDKは[内部export整理後の解析](../artifacts/react-dev-fidelity/internal-export-review/rea/review.json)。インストール済み配布物を対象とし、依存実装を含みません。ファイルhashとcurrent distの対応は同じ記録のinstalled-scope.jsonへ保持します。
- 自前サイトは[ヘッダー変更時の解析](../artifacts/react-dev-fidelity/cancelled-navigation/source-rea/review.json)。その後のMarkdownや検証用scriptは別範囲です。依存実装、業務例、生成HTML/JSON、CSS、build rendererを解析した証拠にはしません。
- 依存込みの配布サイトbundleは、過去にmember-mutation alias-state上限で深部解析が中断しています。[制限の原データ](../artifacts/react-dev-fidelity/props-home-integrated/historical-rea-limits.json)を保持し、この問題が解決したとは扱いません。

構文解析の失敗がなくても、graphのpartialや意味解析のunknownを完全解析へ読み替えません。型検査・公開consumer・認可と永続化の契約試験・実画面の比較を、それぞれ別の根拠にします。

[取り消したリンクの検証](../artifacts/react-dev-fidelity/cancelled-navigation/README.md)では、preventDefault済みのclickもSPA移動する不具合を実Egoで再現し、一行のguardを追加しました。通常の移動/focusを含む二検査を維持し、全体1,370ブラウザ検査と82静的検査が成功。自前23ソースのREAを更新し、意味unknown4,194件・構成partialという制限も保持します。

## 削除と移動の区別

未使用処理や重複の削除は、参照・型・実行を確認して記録します。ファイル移動、履歴退避、処理の共通化を、消えたコード量と同じに数えません。source・配布JS・宣言・新しい接続コード・試験の増減を分け、具体的な内訳は[受け入れ監査](completion-audit.md)と個別記録で確認します。

配布検証の[重複コマンド実行関数](../artifacts/react-dev-fidelity/package-command-sharing/README.md)も既存の開発用helperへ統合しました。consumerのcwdを明示し、失敗成果物の保持試験を含む10検査と公開importの開発/本番実行が成功しています。SDKコードの削減量には含めません。 [React配布検証](../artifacts/react-dev-fidelity/react-package-command-sharing/README.md)も同じhelperへ統合し、両consumerの失敗保持を含む11検査とReact公開配布物の型・開発/本番を確認しました。出力上限は既存helperの8MiBへ揃えています。

本体とサイトの[関数重複候補レビュー](../artifacts/react-dev-fidelity/function-duplication-review/README.md)では52ソースのexact AST bodyから3群を確認しました。既存Effect評価器への委譲と型付きの結果投影であり、新しいhelperを増やすための統合は行っていません。全意味重複の不在や未使用コードの証明とは区別します。

[試用資料の整理](../artifacts/react-dev-fidelity/authoring-study-organization/README.md)では、初回試用の節を全文保持し、保守者による後続の型・配送・準備コマンドの経緯を証拠への索引へ分けました。整理前19,426bytesをそのまま保存し、現行は9,582bytesです。SDK58/サイト122生成ファイルは直前の検証済み出力と同一で、これは再試用や実装コードの削減ではありません。

[フォントの追跡状況の補足](../artifacts/react-dev-fidelity/font-tracked-source-review/README.md)では、除外されるWOFF2とGit追跡済みのDisplay TTF二件を区別しました。TTFの通知も確認しましたが、配信WOFF2の再配布許諾は引き続き未確認です。旧原記録の「Optimistic binariesは除外」という広すぎる表現を訂正し、フォントの置換や公開は行っていません。

[Inline codeの方向分離](../artifacts/react-dev-fidelity/inline-code-direction/README.md)では、固定InlineCodeのLTR指定と実computed styleを照合し、周囲の方向を継承していた差をLTR/isolateへ補正しました。長い識別子の折り返しと日本語本文は維持し、六幅の既存検査と実EgoのRTL段落を確認。82静的検査・全1,370ブラウザ検査が成功しています。背景の角の1channel差を解消した証明とは区別します。

[Forkの型宣言](../artifacts/react-dev-fidelity/playground-type-boundary/README.md)は、変更前の出力がstrict TS6/7でTS7016になる問題を再現し、実SDKのWorkflow/Result宣言を教材データへ補完しました。修正後は両コンパイラーの宣言生成・生成宣言consumerが成功。84静的検査・全1,372ブラウザ検査と実Egoの共有Fork検査を確認。remote Sandboxの実作成は行っていません。

## 部品別の残課題

旧12部品とその後の14項目のsnapshotは保持しています。現在の索引は`component-evidence-refresh/inventory.json`です。直前の14項目のうちホーム・本文・表・検索・目次・見出しの六項目で主ソースhashが変わっていました。CSS共有と一部の補助ソースも明示しましたが、完全な依存グラフや再比較の証明ではありません。過去の比較範囲と新しい補完証拠を分け、全項目で全画素一致は未証明のままです。

- パンくずとDeep Diveの代表条件の差は、後続の`breadcrumb-artwork/`と`deep-dive-surface/`で補正済みです。全variantと文量を含む画素比較は未実施です。
- Note／Pitfallは[同一本文の比較](../artifacts/react-dev-fidelity/callout-content-comparison/README.md)で二段落・六幅・明暗の24組を確認しました。寸法は既存実装のまま一致し、内側の影だけ参照の黒8%へ補正しました。後の比較では寸法と、透明な零寸法shadowだけを除いた有効な影が一致します。リスト・コード・任意の本文を含む全variantの画素一致ではありません。
- [本文別の追加比較](../artifacts/react-dev-fidelity/rich-callout-comparison/README.md)はNote/Pitfall・二幅・明暗・三種類の本文の24組。採取したCSSと幅/高さは一致したが、画素差と絶対位置の端数差が残る。初回の無装飾リンクによる比較ミスは修正前後を保持し、製品の不具合と扱わない。全variantの画素一致は未証明のままである。追加の[角の診断](../artifacts/react-dev-fidelity/rich-callout-comparison/corner-probe/README.md)では、同じ矩形のrich Noteの差はリンクでなくinline code背景の角に限定され、channel差は最大1だった。幅0のsolid borderを揃える対照では改善せず、製品CSSへ反映していない。
- 見出しは`reference-heading-parity/`で同じタイトルへ正規化した四条件を比較しました。選択した測定値の一致は、全本文の一致ではありません。
- ホームの共通コード/結果枠は[制御した構図比較](../artifacts/react-dev-fidelity/controlled-home-workbench/README.md)で四幅×短い/高い内容の8組、32矩形が参照と一致。ファイル名のTextフォント・30px行高/39px見出し、影、mobile境界線、desktop負余白を固定ソース/実表示へ補正しました。以前のローカル見出し寸法の解釈と、遅延描画で無効だった初回測定は原記録を保持して訂正しています。
- ホームの七節・五実行例は[結果カード](../artifacts/react-dev-fidelity/home-preview-panels/README.md)と[実例後の補足](../artifacts/react-dev-fidelity/home-example-explanations/README.md)を持ちます。参照元のUI出力と業務出力は異なり、各節固有の文量・画像・UIの画面比較は残っています。共通枠の矩形一致をホーム全体の一致には読み替えません。
- ホームの観測見出しは[本文を変えないコピー補正](../artifacts/react-dev-fidelity/home-heading-copy/README.md)で「実行を追う」に短縮しました。フォント・幅・余白を保ち、15幅×明暗の210見出しで主要語句の分割がないことを確認。途中の候補はヘッドレス検査を通っても15pxスクロールバーのある320pxでは「ルール」が割れたため、その記録を保持し、305pxの内容幅相当probeを加えています。全日本語の分割や参照サイトとの画素一致の証明ではありません。
- [現行の全体検査件数](completion-audit.md#現在の検証結果)と432表示条件はローカルサイトの回帰です。参照サイトとの全ルート画像比較を行った件数ではありません。コードコピー等の意図した拡張も同一性の主張から分けます。

未照合部分を対応表やhashへ置き換えて完了扱いにはしません。元の測定・失敗・旧snapshotは保持しています。


この部品別索引のhashはsnapshot作成時点のものです。現在のソースとの再比較や全variantの検証を、ファイルの存在確認だけで代用しません。

## 時系列の原記録

今回整理する前の全文は[索引の履歴](../artifacts/react-dev-fidelity/fidelity-index-separation/README.md)へ、byteを変えずに保存しました。「最新」「現行」などの表現もその当時の記録です。現在の検証結果として使う場合は、冒頭の受け入れ監査で対象と時点を確認します。以前の[942行の原文](../artifacts/react-dev-fidelity/history-before-concise-index.md)も保持しています。

履歴内の相対リンクは元のdocs/配置を基準とします。artifactはGit対象外のローカル証拠で、cloneだけでは存在しません。npm・利用者向けサイトの配布物にも含めません。履歴の退避はコード削減や未確認事項の解消ではありません。
