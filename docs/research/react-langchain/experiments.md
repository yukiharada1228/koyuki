# 実験と再現方法

本体へのLangChain依存追加はしていない。以下はignored artifactsに作る別consumerで、公開importだけを使う研究用fixture。外部のLLM・メール・DBへ業務I/Oを行わない。インストールはnpm registryへの通信を伴う。

## 配布物の実行・型・宣言

```sh
# 既に現行ソースからbuild済みなら最初の行は不要。
npm run build
node scripts/research-framework-reference.mjs
```

runnerは`artifacts/framework-reference-*`へconsumerを作り、既存のdistから`npm pack --ignore-scripts`したローカルtarballを入れる。registryのalpha.8そのものとは区別する。React 19.3.1、@langchain/core 1.5.1、Effect 4.1.7、TS7.0.2/6.0.3、@cloudflare/workers-types 5.20261128.1を固定。transitive lockfileと実行ログもconsumerへ残す。rootの依存やバージョンは変更しない。生成先を毎回変え、前の証拠を上書きしない。

| 比較・対照 | 確認できたこと |
| --- | --- |
| React createElement | component本体は呼ばれず、propsを含む記述を作る。開発版のprops freezeを確認。productionの深いfreeze保証とはしない |
| Context | Reactのfallbackと、KoyukiがProvider欠如を拒否する設計の違い |
| Result失敗 | LangChainの値pipeは失敗-shaped dataでも後続を呼ぶ。Koyuki workflowは後続を止める |
| 例外 | 両者のthrowは失敗する。Koyukiでは想定外例外を業務Resultへ勝手に変換しない |
| 設定 | withConfigは新wrapper。並行した呼び出しの入力・configurable labelが混ざらないことをその例で確認。信頼された認可情報の保証とはしない |
| graph | getGraphの呼び出しで業務関数は0回。図は明示した合成の観察 |
| streamEvents | 一度のstreamEventsに内部イベントとrun IDが載る。入力データも含む。invokeの後に別途streamEventsを呼ぶと2実行になる |
| 中断 | 非協調的I/Oはcallerのreject後も完了し得る。中断＝rollbackとはしない |
| retry | save→notify全体のretryでnotifyの一時失敗によりsaveが2回走る。receiptやDBを省いた意図的な反例 |
| 共有 | 同じRunnableをMapで2回参照すると2回取得。要求内dedupとは異なる |
| 並列 | 調べたMap.invokeの兄弟はmaxConcurrency:1でも2並列。batch等の別APIへの一般化はしない |
| Effect Result | Result.genは同期的な純粋合成。Effect.fromResultでEffectへ明示接続できる |

16実行テストが成功。TypeScriptでは次を別に検査する（node --test成功を型検査の代わりにしない）。

- typed pipeとKoyuki.thenの不正接続を拒否。
- RunnableSequence.fromは不正な中間接続を受け入れ、実行時の反例に対応すること。
- JSXのStep propsが個別に正しくても、兄弟の接続型は保証されないこと。
- 検証済み情報を省いた業務遷移を拒否。
- 入力・成功・エラー型をEffect Resultの純粋合成、Effectへの境界、生成宣言のconsumerまで保持。
- ResultをEffect.genへ直接yieldする不正な接続を拒否。Effect.fromResultを使う。
- TS6/7でstrict、宣言生成と宣言だけを読むconsumer。生成された純粋関数も実行。

## Workers専用型のResult比較

runnerの各TS版で、libはES2022、typesは@cloudflare/workers-typesだけ、skipLibCheck:falseにする。DOMやNode型の追加、上流宣言のパッチはしない。

- `import type {Result} from 'koyuki'`は成功。
- `import type {Result} from 'effect/Result'`は上流のStorage/globalThis.cryptoの2診断を再現する。

runnerは後者を期待した反例として確認する。単に非0ならよいとせず、2診断の内容を照合する。TS7とTS6で終了コードが1/2と異なるので、診断内容を契約にし、終了コードの番号だけを契約にしない。これは直接Effect Resultを公開する際の現在の型互換の制約であり、Resultの実行時の純粋性を否定しない。

## reaの実利用

公式Skillの固定参照：morluto/rea `4dafa3a58e0b7d023798bc669142be0b3f259b43` の `.agents/skills/reverse-engineer-anything/SKILL.md`。既存の読了SkillとSHA256が一致した。CLIはrea-agents 6.10.1。既定Node26.12.0はCLI要件を満たさないため、既存Node26.13.1をPATHで選んだ。OSのNodeは変更していない。CLIはtarget外の/Users/yukiharadaから呼び出し、MCP登録や追加のnative engineは導入しない。

Reactの既存Evidence：
- 対象：node_modules/react（19.3.1）
- 25ファイルinventory、24 JS解析、176417 bytes、parse failures 0、findings 248。
- Evidence：`ev_e2d15fb01ce160ca1f47ecdfb6004fc519aa48cd78140e717c6e4971a521fab8`
- 親subject SHA256：`aa32ccb745dc5de3e7ddb0fc598f85a77a523934fd7c2021e419f8f71ea06b55`
- 初回解析のenvironmentはnull。初回Node版を後から推測しない。

LangChainの新しいEvidence：
- 対象：@langchain/core@1.5.1のdist/runnables。
- 82ファイルinventory、選択したbase.js/config.js/branch.js/graph.js/passthrough.jsの5 JSを解析。
- 87617 bytes、10364 AST nodes、parse failures 0、findings 138。
- Evidence：`ev_a5093539e0e9bd17b682051d0b151a78d4cdca327df3c9532184e5a3084d33ab`
- subject SHA256：`aa38014c34de7670135adaff9bef14d496b555829a8192ccaf96d776dac48188`
- summary：`ev_d6689034259d1b090620d72993cb907e037f6f3bdc59953bcd87710338131f5e`

再現する呼び出しの形（出力先は新しい名前を使う）：

```sh
env PATH="/Users/yukiharada/.nvm/versions/node/v26.13.1/bin:$PATH" \
  npx --yes rea-agents@6.10.1 analyze-javascript-application \
  /absolute/consumer/node_modules/@langchain/core/dist/runnables \
  --source-paths-json '["base.js","config.js","branch.js","graph.js","passthrough.js"]' \
  --max-semantic-nodes 20000 --max-semantic-nodes-per-file 8000 \
  --max-semantic-unknowns 10000 --detail summary \
  --evidence_output /absolute/new-output.evidence.json --json
```

最初の選択に型専用のtypes.jsを含めた呼び出しは、実ファイルがないためinvalid_requestとなった。実inventoryを確認して除外した。変更なしの再試行はしていない。

重要な限界：77ファイルは選択範囲外、semantic graphは部分的、4963のsemantic unknownsがある。summaryのcomplete-within-viewはsummary投影の全件であり、全LangChainの解析完了ではない。JSを静的な構文として読み、bootstrapは実行しない。Promise/設定/graph候補は上の実行試験と別の証拠。完全なsource/bundle同値性やReact互換を証明しない。

## 講演と既存契約の再確認

- 保存字幕を渡したlecture-audit：3本、4034行、84区間のhash・割当検査。
- lecture-decks：3 PDFのhashと既存レビューmetadata。今回の全198頁の再読ではない。
- lecture-records：9試験。
- Koyuki関連：101試験（最初の71＋途中I/O・登録確認の30）。構成、Resource、要求スコープ、capture、純粋domain、Workflow観測、実行、中断。

前回削除したruntime.tsへの参照によりlecture-auditが最初は失敗した。構成の実体であるcomposition.tsへ4 JSON内11参照を修正し、statusや原文のhashは変えずに再検査した。修正前JSONはartifactsに保存した。ここを「最初からすべて成功」と記録しない。

今回再実行していないもの：全体1,397テスト、全adapter/性能試験、GitHub CI、実ブラウザ、実workerd上の新設計、実メール、LLM、独立した人間の試用。新設計自体の実装・公開はこの調査の完了条件に含めない。

## 証拠の保存先

`artifacts/zero-base-research/`に固定ソース、元のdirty差分とhash、rea Evidence/summary、選択実行のログ、講演検査、元JSONを保持する。再現runnerのconsumerは末尾ログに出る`artifacts/framework-reference-*`。追跡するmanifestにはソース・実験・ログのhashを記録し、大きい上流ソースやEvidenceそのものはGitへ追加しない。
