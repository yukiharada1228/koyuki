# 宣言の診断CLI

Issue #6。リポジトリの開発ツールとして、宣言から出したJSONを検査します。npmの公開CLIやTypeScript compiler pluginではありません。

```sh
node scripts/check-declarations.mjs manifest.json
node scripts/check-declarations.mjs --json manifest.json
```

標準入力は`-`です。終了コードはエラーなし0、宣言エラー1、JSON読込み/引数エラー2です。warningだけなら0です。JSON Pointerで問題の位置と修正案を報告します。

## 入力

`operations`へ操作の`name`と`describeFlow(source)`で得た`flow`を渡します。Reactの操作は宣言オブジェクトのnameを参照し、接続のために名前を再入力しません。必要なら`references`へ、同じmanifest内で登録されている必要がある操作名を明示します。これらは診断用の参照で、実行時のイベント配送や操作の接続を追加するAPIではありません。

```json
{
  "operations": [
    { "name": "expense.submit.v1", "references": ["expense.approve.v1"] },
    { "name": "expense.approve.v1" }
  ]
}
```

この短い例はflowを省略しているためOpaqueOperation警告になります。実際のメタデータ作成例と実行しないことの検証は`tests/declaration-diagnostics.test.ts`にあります。タグは実際の保存ノードから操作名、経費は公開された操作宣言からnameを取得し、flowを付けます。

CLIはアプリのモジュールをimportせず、渡されたJSONを読むだけです。JSONを生成する外側のスクリプトがユーザーコードをimportしたときの副作用まで防ぐものではありません。`describeFlow`の生成自体は業務ルールを実行しません。任意の関数本体、型、JSXの木から必要な業務データや配送先を自動推測しません。

## 診断

| 種別 | 意味 |
| --- | --- |
| DuplicateOperationName / InvalidOperationName | 重複または無効な安定名。宣言を共有するか、名前を修正 |
| UnregisteredOperation | referencesの対象がmanifestにない。登録範囲か参照を修正 |
| DuplicateNodeId / UnregisteredNode | 構成図のノードIDが重複、またはedgeが未知のIDを指す |
| MissingBranch / InvalidBranchChoice | 明示したbranchにyes/no経路がない、またはedgeのchoiceが不正 |
| AmbiguousTraceName（警告） | 表示名による構成図とtraceの対応が曖昧。操作の誤接続とは異なり、実行のspan IDは別 |
| OpaqueOperation / OpaqueStep（警告） | 内部の宣言が見えない。検査済みとは扱わない |
| InvalidManifest / InvalidFlow / InvalidNode / InvalidReferences | 診断に必要な形が不正。describeFlowの出力と入力schemaを確認 |

関数の入出力型はTypeScriptが検査するため、同じ型エラーを独自に再実装しません。現行の操作名はMapと宣言オブジェクトで扱い、`constructor`等を予約語として禁止しません。状態名の網羅性はUnion/TypeScript、有限状態の到達可能性は`koyuki/testing`の明示モデルで検査します。存在しない状態metadataを補って検査したとは主張しません。

## CIと制限

`npm run check`が`shared/declaration-diagnostics.test.mjs`を実行し、`npm test`が実際のタグ・経費metadataからCLIを実行します。CLIは既存のReact登録時検査や型検査を置き換えません。manifestに載せなかった操作・参照は検査できず、古いmanifestが現行アプリと一致することも自動保証しません。ソース行番号やエディター診断は提供せず、JSON内の位置を示します。
