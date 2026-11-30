# 開発する

`npm ci`で依存を取得します。本体は`packages/koyuki/src/`、Reactサービスの独立サンプルは`examples/react-server-bookings/`、業務と実行基盤の試験は`tests/`です。

`tests/`の直下が回帰・型接続試験、配下の業務ディレクトリが試験から使うfixtureです。`tests/experiments/`の比較用業務も配布APIではありません。試用アプリケーションは`examples/`、開発ツールは`scripts/`、利用者向け文書は`website/`へ置きます。Reactの配布実装と試験を分ける方針を参考に、Koyukiでは小規模な構成を保ちます。

## 検証

`npm run check`、`npm test`、`npm run check:package`、`npm run test:react:server`、`npm run test:react:bookings`を実行します。公開入口から到達しない本体（サブディレクトリを含む）や、削除したAPIの配布物が残ると検査を失敗させます。構成検査は静的import、文字列の遅延import、型importを辿ります。対象を確定できない式の遅延importは診断を返します。検査自身も独立fixtureで到達・未到達・禁止依存・パッケージ外参照を確認し、`npm run check`から実行します。

配布パッケージの固定consumerは`scripts/fixtures/package/`へ置きます。`check:package`と`test:react:server`のスクリプトはこれを独立プロジェクトへコピーし、公開importを型検査して開発/本番で実行します。試験用コードをSDKの配布対象へ含めません。パッケージ検査に失敗したconsumerは表示した一時パスへ保持し、成功時だけ自身の一時環境を片付けます。`check:package`は実パッケージを変更しない故障fixtureで、この保持契約も検査します。

`npm run build`は、対応する本体ソースがなくなったdist直下のJS/宣言ファイルを、配布対象から`artifacts/distribution-builds/retired-*`へ移します。内容は削除せず、過去の退避先も上書きしません。現在のソースに対応する出力は通常どおりTypeScriptが生成します。無関係な拡張子やサブディレクトリは、この整理処理の対象にしません。

`npm run test:workers`は独立した配布物consumerを作り、Workers専用型・生成宣言・Wrangler生成型・ローカルworkerdの開発/本番モードを検証します。検証用依存はconsumer内へ入れ、本体へWranglerを依存させません。検証ディレクトリと失敗を含むログをartifactsへ保持します。

## ドキュメント

`npm run docs:dev`でhttp://127.0.0.1:4173を開きます。本文は`website/content/`、ナビゲーションは`website/pages.json`、実行可能な例は`website/examples/`です。[サイトのREADME](website/README.md)を入口にし、生成・検索・教材の内部契約は[サイトの設計](website/architecture.md)を参照します。

教材の実行契約は`scripts/fixtures/docs-examples/runtime-consumer.ts`へ置き、READMEの例数に依存するimport loaderだけをスクリプトで生成します。固定のTypeScriptを長い文字列として埋め込まず、検査対象の例と同じ独立consumerでコンパイル・実行します。 React importを拒否して業務関数とReferenceを単独実行する固定のNodeプログラムは、同じfixtureディレクトリの`react-free-consumer.mjs`です。実行スクリプトはこれをconsumerへコピーし、各TypeScript版の出力へ接続します。React拒否の共通ポリシーは`scripts/fixtures/package/reject-react.mjs`に置き、Nodeの`--import`で検証プロセスだけへ読み込みます。通常のReact consumerやSDKへは組み込みません。

配布後の宣言ファイルから使う型検査は`scripts/fixtures/docs-examples/declaration-client.ts`へ置きます。`test:docs:examples`が独立consumerへそのままコピーし、TypeScript 6/7で実際の生成宣言に接続します。fixtureの`./out/`はそのconsumer内の出力先で、リポジトリ内の内部ソースへの接続ではありません。

API変更後は`npm run docs:api:update`で生成宣言と説明先を更新し、`npm run docs:check`と`npm run test:docs:examples`を実行します。ブラウザで新しい導線・検索・desktop/mobile表示も確認します。

三操作を組み立てる経費教材の元ソースは`examples/react-server-expenses/`です。サイトの掲載コードも配布物のconsumer検査もこのソースを使います。`tests/expense-authoring.test.ts`で状態・権限・保存・再送・通知を検査し、`tests/action-inline-generics.test.ts`で共通Hook内の取得関数の型推論を検査します。

設計変更前には[開発資料の索引](docs/README.md)から、React root・Effectの契約と現在の完了監査を確認します。利用者向けの教材と、過去の調査・検証履歴を分けて扱います。

サイトのビルド前検査は`website/check-document-links.mjs`に置き、通常リンクとSVG symbol参照を区別します。生成HTMLの属性順序やdata属性をリンク先と取り違えない試験は`website/tests/document-links.test.mjs`にあります。不正な入力では以前の生成サイトを退避・上書きする前に失敗させます。
