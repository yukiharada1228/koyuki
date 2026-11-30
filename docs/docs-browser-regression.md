# ドキュメントのブラウザ検査

利用者向けのサイトは`website/`、共有シナリオは`website/tests/scenarios.mjs`にあります。最新の件数・生成物・画像・未実施範囲は[受け入れ条件](completion-audit.md#現在の検証結果)へ集約します。過去の件数を合算したり、古い成功結果を現行版の結果として扱ったりしません。

## 実行する

`npm run docs:dev`でローカルサイトを起動します。ブラウザ検査中は生成物を固定し、別のビルドで置き換えないようにします。通常のビルドは以前の出力を`artifacts/website-builds/`へ退避します。

- `npm run docs:check`：APIとの対応、掲載コードの型、静的HTML、リンク・fragment・SVG、配信・不正ビルド時の出力保持を確認します。
- `npm run test:docs:examples`：教材を公開tarballの独立consumerへ入れ、TypeScript 6/7・宣言生成・生成宣言からの利用・開発/本番実行を確認します。
- `npm run test:docs:browser`：既存のCI Chromiumアダプターで共有シナリオと接続待ちの回帰検査を実行します。対象は既定で`http://127.0.0.1:4173`、変更する場合は`DOCS_URL`です。

ローカルの画面操作はego-browserを優先します。installed skillを読み、`ego-browser skill`の現行手順でTaskSpaceを作成・再利用します。`website/tests/ego-adapter.mjs`の`runEgo`も同じ共有シナリオへ接続します。CLIの接続・scroll等に問題があれば、実際の状態と失敗を保存してから必要なfallbackを説明します。ネイティブなpointer/keyboard操作を、DOM clickや強制的なhidden解除へ置き換えません。

CIは対応するChromiumを準備します。`playwright-adapter.test.mjs`はブラウザを起動せず、共通Page面のfocus・keyboard・待機・HTTP statusの転送を検査します。ローカルの成功を、GitHub上のCI成功とは呼びません。

## 継続して検査する範囲

| 対象 | 確認内容 |
| --- | --- |
| 全ページの配置 | 全36ページを六幅・明暗で測定。本文・サイドバー・目次・見出し・前後リンク・横はみ出し |
| ホーム | 八幅・明暗、7節と5実行例。文字組み・背景・ファイル名・カード・教材への導線・trace・props・観測・再送の教材 |
| ナビゲーション | ヘッダー・モバイルdrawer・現在位置・前後移動・404・fragment・検索からのfocus |
| 検索 | 五幅・明暗、IMEイベント、keyboard選択、履歴・お気に入りと再読み込み/削除、Escape |
| 本文 | 通常/番号付きリスト、学習カード・表・コード・コピー・パーマリンク・補足の開閉、語句の折返し |
| 課題 | CodeMirrorの編集・ファイル切替・二問の選択・ヒント/解答・明示的適用・Reset・直接リンク・Back |
| Forkとプレビュー | 最新編集のexport、popup/失敗/再試行/終了。プレビュー接続を遮断した場合もsource exportを維持し、接続前にRPCを送らない |
| ブラウザ診断 | console error・未処理例外/Promise拒否・security診断を監視。意図的な陽性controlで監視自体を確かめ、実ケースとは分離 |

EgoとChromiumは同じシナリオを使いますが、実行環境と補助APIは同一ではありません。CIの接続遮断・診断監視は`ci-browser.mjs`、共通のsource export契約は`fork-scenario.mjs`にあります。意図したHTTP 404はJavaScript例外と区別します。エラーを隠すためにconsoleを上書きしたり、業務コードへcatchを追加したりしません。

## 現行版のhydrationを確認する

`artifacts/react-dev-fidelity/current-hydration-audit/`は37ルート・二幅・明暗の148回の新規文書読み込みを記録しています。検索の実ハンドラー、コピーcontrol、モバイルdrawer、HTTP statusとCDP診断を検査しました。最初の検査で見つかったLearnのsecurity警告は、`sandpack-startup/`でライブラリの開始通知を待つ形へ修正しました。前後の結果を保存し、修正後にも同じ148条件を確認しています。

この記録はHTTP cacheを強制的に無効化した起動速度測定ではありません。コピー成功のUI feedbackを確認する148監査と、実際のclipboard payloadを照合する既存シナリオも区別します。詳細な再実行用スクリプトのTaskSpace IDはその実行の記録です。再実行時は現行guideに従い、自分のTaskSpaceと対象URLを指定します。

## 判定の限界

Forkの作成APIとpopupは試験用応答へ置き換え、リモートSandboxを作りません。通常の外部プレビューについて実iframeで確認した結果も、外部サービスの稼働保証やCodeSandboxエディターへの実作成とは分けて記録します。

IMEはDOMイベントの模擬、Windowsのキー表示はplatformの模擬です。実スクリーンリーダー、人間の初見評価、全画像の人間による目視、react.dev全ページの画素一致、Cloudflare本番は別の確認です。SDK・Workersの検査も、サイトの検査を実行しただけでは再実施したことになりません。

履歴と失敗は[参照記録](react-dev-fidelity.md)から辿れます。整理前の本文は`artifacts/react-dev-fidelity/sandpack-startup/docs-browser-regression.before.md`へ内容を変えずに保持しています。履歴の移動は独自実装の削減量へ数えません。
