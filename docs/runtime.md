# ランタイムと依存の方針

未公開開発版はEffect 4.1.7を唯一の実行基盤として利用します。[単一基盤への移行](effect-unification.md)、[公開型とWorkersの検証](effect-followup.md)を参照してください。以下の公開版についての記録と区別します。

alpha.4〜alpha.6の公開版は実行時・型とも外部依存ゼロ。alpha.3以前にはnode:crypto依存がある。
次の開発版では既存ライブラリの利用を認め、以下の契約とする。公開済みalpha.6の内容は変更しない。

- ECMAScript組み込みとWeb標準APIのみを使用する。
- Node / Bun / Denoなど特定ランタイム固有のAPIをコアに持ち込まない。
- 現在の配布JSは外部パッケージをimportしない。dependenciesには公開型が参照する`@standard-schema/spec@1.1.0`を含む。optionalDependencies・peerDependencies・同梱依存は空。将来の実行時依存は目的と互換性を確認して採用する。
- 公開する型定義はStandard Schemaの型を参照するが、@types/nodeなどランタイム固有の型パッケージを要求しない。
- ビルド・テスト・ドキュメント・サンプル用の依存はdevDependenciesへ置く。
- DBやHTTPなどのアダプターはコアの外で利用者が選ぶ。現在のSQLite・React・Honoサンプルをコアからimportしない。

コアで現在必要なのは、Promise、Map、Set、WeakMap、Symbol、JSONなどの組み込みとstructuredClone。
Object.hasOwnなどES2022の機能も使用する。必要な標準機能を備えた環境を対象とし、polyfillは同梱しない。
将来暗号機能が必要になった場合もWeb Cryptoなどの標準APIを検討し、node:cryptoへのfallbackをコアへ埋め込まない。
現在の決定の一致確認は暗号ハッシュを必要としないため、正規化文字列を同期比較する。

## 自動検証

```sh
npm run check:package
npm run test:portable
```

check:packageは次を検証する。

1. Node型を読み込まず、ES2022とDOMの標準型だけでコアをビルド。
2. 実際のnpm tarballを一時ディレクトリへ開発依存なしでインストール。
3. 実行依存のメタデータと、npmがインストールした依存ツリーを確認。
4. 全配布JSモジュールをブラウザ向けにbundleし、パッケージ外へのimportがないことを確認。
5. @types/nodeを持たないconsumerで、全配布型定義と利用例を型チェック。

test:portableはビルド済み入口をブラウザ向けにbundleし、NodeグローバルのないVMで通常実行・詳細記録・再送を確認する。
検証スクリプト自体のNode・esbuild・TypeScriptは開発用で、配布物の実行依存にはならない。

## 実環境の検証結果

[ブラウザとWorkersの検証例](../examples/portability/README.md)で、Chromium 156とCloudflare Workersの公開環境で同じ業務定義を実行した。
通常実行・再送・詳細記録・保存結果不明からの回復が一致。nodejs_compatは無効、Worker bundleに外部importやNode shimなし。
各呼出し内のメモリ保存による互換性の検証で、永続DBや要求をまたぐ再送はこの例の対象外。
実環境ではprocessとBufferが存在したが使用していない。APIが存在することと、依存することは区別する。

Safari / Firefox / Deno / Bun / 他のエッジ基盤は未確認。
SQLiteを使うサンプルには引き続きNode.jsが必要。

公開後の同じ依存契約は `npm run check:package:registry` でnpmから確認できる。

開発版Applicationのイベント所有権・購読・revisionの契約は
[業務宣言からApplicationまで](application-development.md)に記載。

通常の業務処理では[決定値と診断用snapshotを分離する](opaque-decisions.md)。
実際のSymbol属性やクラスをsaveへ渡す場合もWeb標準APIだけを使い、Node globalsなしのbundleで検証する。

依存の採用理由とValibot・fast-check・Effectの配置は[既存ライブラリの利用方針](library-adoption.md)に記載する。
