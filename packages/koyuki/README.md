# Koyukiの本体

公開入口はルートの[package.json](../../package.json)のexportsで定めます。HooksとJSXはReactから利用します。

| 入口 | 実装 | 責務 |
| --- | --- | --- |
| `koyuki` | [src/index.ts](src/index.ts) | 取得・計算・保存を含む業務実行 |
| `koyuki/core` | [src/core.ts](src/core.ts) | DomainのResult・Workflow・検証 |
| `koyuki/react-server` | [src/react-server.ts](src/react-server.ts) | Reactによる構成と操作の受付 |
| `koyuki/testing` | [src/testing.ts](src/testing.ts) | モデル探索と反例の検査 |

## 実装の配置

以下は本ディレクトリの`src/`配下です。

- `react-server.ts`：公開の型付き操作、rootの起動・更新・終了とcommit済みハンドラーの受付。
- `react-host.ts`：内部のReact reconciler設定、hostノードの操作と表示/非表示。公開入口ではなく、業務関数の実行器は持ちません。
- `workflow.ts`・`result.ts`・`validation.ts`：純粋な業務関数、失敗のデータ境界と検証。
- `action.ts`・`process.ts`・`model.ts`・`business.ts`：取得・計算・保存の接続。
- `effect-runtime.ts`：Effectによる実行と観測。
- `replay.ts`・`receipt-program.ts`・`transaction.ts`：再送と保存境界。
- `testing.ts`・`testing-sequences.ts`：モデル探索と反例の縮小。

本体は公開入口から到達するものだけを保持します。サンプルとDB adapterはリポジトリ直下の[examples](../../examples/)、試験と検証用fixtureは同じく[tests](../../tests/)に置きます。配布する本体の`src/`へ試験用fixtureを混ぜません。
