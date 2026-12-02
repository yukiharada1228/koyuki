# 1.0.0-rc.1

1.0.0に向けた最初のリリース候補です。安定版の公開やlatestへの昇格ではありません。公開処理は同一SHAのChecks成功とdry runの後、rcタグのみへ行います。現在の公開状況はnpmのdist-tagsと公開runを確認してください。

## alpha.13からの変更履歴

- [1.xで維持する契約](api-contracts.md)を確定。四つの公開入口、入力・成功・エラー型、失敗停止、rootの寿命、保存・receipt再送・観測の意味とadapterの責任を定めました。
- 公開手順をalpha専用からalpha/rc共通へ整理。版番号・channel・publishConfig.tagを照合し、選択していないタグとlatestを保持します。
- 業務の実行コード、公開export・型宣言、依存版、永続操作名・receipt/outboxの形式はalpha.13から変更していません。APIの追加・削除はありません。
- alpha.12以前からの型付き操作の代入制約はalpha.13で導入済みです。RCで新しい型制約を追加したものではありません。

公開前の候補tarballと公開alpha.13を比較し、distの58個の実行・宣言ファイル、exports、dependencies、peerDependenciesの一致を確認しました。比較記録はartifacts/release-rc1/runtime-comparison.jsonです。README・版番号・公開channel等の配布メタデータは変更しています。

## 対応環境

| 対象 | 検証する範囲 |
| --- | --- |
| Node.js | Node 26、ESM。Node 22/24・Bun・Deno・CommonJSは未検証 |
| TypeScript | strict、6.0.3と7.0.2。公開import・宣言生成・生成宣言client |
| React | peer ^19.3.0。19.3.0/19.3.1で開発・本番を検証。react-reconcilerは0.34.0固定 |
| Effect | 4.1.7固定。利用者の業務関数にEffect型を要求しない |
| Workers | Workers専用型5.20261129.1、workerd 1.20261127.1、Wrangler 4.169.1。ローカルworkerd/D1、Node互換を両方無効にする設定 |
| ブラウザ | fixtureのbrowser bundle実行とサイトのブラウザ回帰を区別。任意ブラウザ・RSC・React DOMのSDKとしての対応は約束しない |

Workersのnode_compat_v2有効時の既知制約、React stateがプロセス内であること、開始済みI/Oをunmountが中断しないことは維持します。DB原子性・CAS・receipt・outbox・認可・通知先の重複排除はadapterの契約です。人間の使いやすさ・第三者本番運用の実証とは区別します。

## 移行

alpha.13からはパッケージの版を更新します。Reactの構成、業務関数、安定名、既存receiptはそのまま使います。

```sh
npm install koyuki@1.0.0-rc.1 react@19.3.1
```

rcタグで追う場合はkoyuki@rcを使います。koyuki@alphaはRCへ切り替わらず、タグなしのkoyukiもlatestが維持されるためRCを選びません。

alpha.12以前では、ServerOperationDefinitionのInput/Outputを変更する別名を元の宣言または同じ型の別名へ戻してください。unknownの外部入力は検証してexecuteへ渡します。旧独自JSX/Contextからの移行は[移行Reference](../website/content/reference/migration.md)を参照してください。型アサーションによる回避は案内しません。

## 公開後に適用する検査

各スクリプトへKOYUKI_PACKAGE_SPECを渡すと、checkoutをpackせず、npmの公開tarballを取得し、同じfixture・期待値で検査します。

```sh
KOYUKI_PACKAGE_SPEC=koyuki@1.0.0-rc.1 node scripts/test-react-server-package.mjs
KOYUKI_PACKAGE_SPEC=koyuki@1.0.0-rc.1 node scripts/test-booking-alpha11-study.mjs
KOYUKI_PACKAGE_SPEC=koyuki@1.0.0-rc.1 node scripts/test-react-workers-package.mjs
KOYUKI_PACKAGE_SPEC=koyuki@1.0.0-rc.1 node scripts/react-quick-start.mjs --verify
KOYUKI_PACKAGE_SPEC=koyuki@1.0.0-rc.1 node scripts/test-docs-examples.mjs
KOYUKI_PACKAGE_SPEC=koyuki@1.0.0-rc.1 node scripts/react-server-bookings.mjs --verify
```

型と宣言client、React最低版、正常・失敗停止・保存回数、SQLite/CAS/receipt/outbox/再送、プロセス停止後の返金回復、Workers専用型・ローカルD1、掲載教材を確認します。候補SHAのCI、dry run、公開run、配布ハッシュとpublic consumerの結果はartifacts/release-rc1/へ保持します。公開前の候補検査だけで、公開配布検証済みとは扱いません。

## 公開・配布物検証の結果

2026-12-03 JSTに`koyuki@1.0.0-rc.1`をrcタグへ公開しました。公開元は`e7d780f2e133682b8fa80569ea136743a75ddc5a`です。契約文書は`69e56ec`で独立してコミットし、RC準備とともにmainへpushしています。

- [同一SHAのChecks](https://github.com/yukiharada1228/koyuki/actions/runs/46933896997)：成功。642テスト、23件の公開ポリシー検査、86件の文書検査、配布物・Workers・ブラウザ回帰を含みます。
- [公開dry run](https://github.com/yukiharada1228/koyuki/actions/runs/46934252836)：成功。版・SHA・channel・配布内容を確認しました。
- [OIDC公開と配布ハッシュ検証](https://github.com/yukiharada1228/koyuki/actions/runs/46934309885)：成功。公開tarballは公開runのCI成果物とSHA-512が一致し、provenanceにも公開元SHAが記録されています。
- タグはrc=1.0.0-rc.1、alpha=0.1.0-alpha.13、latest=0.1.0-alpha.0です。rc以外は変更していません。
- 上記6種類の公開tarball検査はすべて成功しました。React 19.3.0/19.3.1・TS6/7・開発/本番の8構成、予約の29契約、SQLiteの再起動回復、Workers専用型・ローカルworkerd/D1、Quick Start、掲載教材と生成宣言clientを確認しています。
- 公開RCと公開alpha.13を直接比較し、58個の実行・宣言ファイル、公開exports、依存版の一致も確認しました。

最初のCIでは、Referenceへ契約リンクを追加したため既存のブラウザ検査の部分一致セレクターが二件に一致しました。対象の永続再送リンクを明示し、期待値やリンクを削除せずに修正しています。ego-browserで両リンクの見出しフォーカスを確認し、その後のCI全体も成功しました。

ローカルとCIのgzip archiveには差がありましたが、解凍したtar本体・ファイル一覧・全ファイルは一致しました。公開物の照合基準には実際の公開runのCI成果物を使っています。ローカルtgzのハッシュで公開物を証明したとは扱いません。

検証記録はartifacts/release-rc1/のpublic-integrity.json、public-*.log、public-runtime-comparison.json、provenance-statement.jsonへ保持しています。独立consumerはartifacts/booking-alpha11-consumer-87STmL/consumer、artifacts/react-workers-package-ESeSds、artifacts/quick-start-package-qp96jY/consumerへ保存しました。artifactはローカルの検証記録で、npm配布やcloneには含みません。この結果の追記コミットは公開元SHAとは別です。

これはRCの公開と検証の完了です。安定版1.0.0の公開、latestへの昇格、本番デプロイ、人間や第三者本番利用による評価は行っていません。
