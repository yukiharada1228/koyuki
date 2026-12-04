# 設計と検証の記録

利用者向けの教材・Referenceは[ドキュメントサイト](../website/README.md)にあります。このディレクトリは実行モデル、採用判断、検証の証拠を読むための開発資料です。過去のAPIを現在の使用方法として案内しません。

## 実装を変更するとき

- [React rootの実行モデルと寿命](react-server-renderer.md)：登録、commit、dispatch、更新、終了の契約。
- [Effectの実行基盤](runtime.md)：純粋な業務関数との境界、失敗・例外・永続化の役割。
- [書き心地の試用](react-authoring-study.md)：追加操作の課題、公開配布物の受け入れ検査、保守者AIレビューと初見評価の区別。 課題・初回結果・残る負担を先に読み、後続の保守者検証と整理前の全文は別の記録へ辿れます。

`scripts/shared/`には、複数の開発コマンドで同じ契約を使う補助処理を置きます。実例準備と二つの配布検証が使う子プロセス実行で、SDKや業務の実行基盤ではありません。検査は`npm run check`へ接続しています。異なる出力上限・ログ・環境の契約まで一律に置き換えません。

## 変更を評価するとき

[内部exportの確認例](../artifacts/react-dev-fidelity/internal-export-review/README.md)では、モジュール単位の到達性に加えて名前ごとの参照を確認し、一回だけのwrapperを削除しました。外部から参照される公開入口や、生きた型を「本体からimportされない」だけで削除しません。

試験用コードの削除前には[fixtureの用途と参照の棚卸し](../artifacts/react-dev-fidelity/verification-fixture-inventory/README.md)も確認します。型接続の検査や比較用の基準実装を、未使用の名前や古い配置だけで削除しません。型検査だけの値には、実行用のダミー関数を増やさず型専用の宣言を使えます。

- [受け入れ条件と現在の根拠](completion-audit.md)：確定した基準での完了と、公開前の確認・制約。最初にここを読みます。
- [ブラウザ回帰検査](docs-browser-regression.md)：実行手順、対象環境、最新の全体結果。
- [react.devのテンプレート比較](react-dev-template-review.md)：全ルートの対応、実測値、意図した差と未確認範囲。
- [参照・検証の索引](react-dev-fidelity.md)：固定したReact/react.devのcommit、REAの解析範囲、現行の証拠と原記録へのリンク。長い時系列記録はartifactへ退避し、過去の件数を現在の結果へ合算しません。

生成物・配布consumer・画面画像・解析結果は `artifacts/` に保持します。Markdownのリンク先は各文書の場所を基準に解決します。バッククォートで記した検証パスは、その文書で示した基準ディレクトリを使います。たとえば完了監査の証拠は`artifacts/react-dev-fidelity/`配下です。artifactはGit対象外で、cloneだけでは揃いません。npm配布物・利用者向けサイトにも含めません。ローカルの検証成功は、リモートCI・本番環境・人間の使いやすさ評価の成功を意味しません。

- [安定版の公開条件](stable-release.md)：対応範囲、API互換性、必須ゲート、今回の型修正、alpha.13の公開配布検証。
- [1.xで維持する契約](api-contracts.md)：公開範囲、型・失敗停止・rootの寿命・保存・再送・観測の意味、adapterの責任と変更区分。

- [1.0.0-rc.1の変更履歴・対応環境・移行](release-1.0.0-rc.1.md)：alpha.13との差分、alpha/rcの区別と公開配布検証。

- [公開RCの返金審査・仕様変更試験](rc-policy-change-study.md)：新業務の追加、propsによるルール変更、保存済み金額・再送・通知の維持と、残る型注釈の評価。

- [1.0.0の公開結果](release-1.0.0.md)：RCとの差分、公開ゲート、OIDC公開・公開配布検証の結果。

- [npmリリース運用](../.github/releases.md)：リリースPR、GitHub Release、OIDC公開と初回設定。
