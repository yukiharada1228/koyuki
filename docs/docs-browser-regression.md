# #12: react.devとの差分とブラウザ契約

参照はreact.dev `15653c0f9b95d6c4845e614e5bcc94c7ee2128f6`。既存の`artifacts/react-reference/react-learn.png`と固定ソースを基準に、今回の1440×1000 / 390×844のKoyuki画面を確認した。上流の画素単位の複製・Reactランタイム互換は完了条件ではない。

| 項目 | 判断 | 受入基準・差分 |
| --- | --- | --- |
| ヘッダー・左ナビ・本文・右TOC | 採用 | desktopの三列、固定ヘッダー、現在位置。Koyukiは小規模な平坦ナビで、Reactの階層全体は複製しない |
| LearnとReference | 採用 | 業務の段階的教材と全公開APIの説明を分け、検索・前後移動で接続 |
| 検索 | 調整 | 外部検索サービスを使わずローカル検索。完全一致タイトルを最優先。Escとキーボード操作、選択後見出しフォーカスを検査 |
| mobile | 調整 | 左ナビをメニュー、TOCを折りたたみにする。本文の横はみ出しなし、長いコードだけ内部横スクロール |
| 配色・テーマ | 採用/調整 | light/darkを保持する。React公式のロゴは使わず独自の雪印と名称 |
| コード | 調整 | 実行検証ソースから取り込み、コピー可能。生成宣言は単体の完成例でないと表示。上流の構文色分け・オンラインsandboxは未対応 |
| スクロール追従TOC・複雑な階層展開 | 対象外 | 目次リンクと現在ページは対応。現在見出しの自動追従は未実装とする |
| 言語切替・Community・Blog・ページ全体copy | 対象外 | 現在の日本語の業務教材に不要。Reactの内容やブランドを流用しない |

## 実測した不具合と修正

検索で同じページへ移動すると見出しフォーカスが発生しなかったため、navigate時にも明示的にフォーカスする。タイトル一致が本文一致に埋もれていたためタイトル優先へ修正した。プログラムによる見出しフォーカスにも輪郭を表示する。ソース等のダウンロードリンクをSPAページとして取り込まないよう、実際のページ一覧だけをSPA遷移する。

自動操作のスクロールとsmooth scrollingが競合したため、回帰検査はprefers-reduced-motionをreduceとして実行する。通常のUIのmotion設定は維持する。失敗ログと途中画像は上書きせず保持した。

## 基準画像と検査

`website/tests/baselines/`にdesktop/mobile × light/darkの4画像を保存。Ego Liteの実画面で見た目を確認した基準であり、別OSのフォント・DPR・描画の画素一致を要求しない。上記の構造・導線の差分を受入基準とする。視覚変更時は同じ幅・テーマで新しい画像を別パスに出し、比較記録を更新する。

共通シナリオは`website/tests/scenarios.mjs`。今回Ego Liteで24検査成功。ログと新しい画像は`artifacts/issues-9-13/browser-1795946869013/`。検査対象は検索結果/なし/Esc、同一ページとキーボードからの検索遷移・見出しフォーカス・フォーカス輪郭、Tabからのskip link、テーマのreload保持、実clipboard書込の完了表示、前後移動、メニュー、TOC、4ページのmobile横幅、404の表示とHTTPステータス。

CIはデスクトップEgo Liteを利用できないためPlaywright Chromium adapterで同じシナリオを実行する。`docs-browser`ジョブでブラウザをインストールし、`npm run test:docs:browser`を実行する。これはVM/bundle検査ではなくChromium実行。初回のローカル対応時点では未pushで新ジョブは未実行だった。後続の[PR #14](https://github.com/yukiharada1228/koyuki/pull/14)で新ジョブの結果を確認する。ローカルのEgo Lite成功とCI成功を混同しない。CI画像・結果はartifactとして保存する。

aria-liveを使う失敗表示、実clipboard完了、選択されたページは検査するが、スクリーンリーダーによる読み上げの人間評価や全WCAG適合は未検証。ライセンス・帰属はwebsite/README.mdとページfooterに保持する。

## PRで初めて実行したChromiumの修正

初回のLinux Chromiumでは`createApplicationTemplate(tree)`という長い見出しが390pxの画面からはみ出し、検査が失敗した。本文と見出しを`overflow-wrap: anywhere`で折り返す。コードブロックはpreの内部スクロールを維持し、文字を非表示にしない。回帰検査も、モバイル時に内容で拡大することがあるinnerWidthと比較せず、レイアウトのclientWidthとscrollWidthを比較するよう修正した。失敗時の画像とログはGitHub artifactとローカル`artifacts/review-pr/`へ保持した。
