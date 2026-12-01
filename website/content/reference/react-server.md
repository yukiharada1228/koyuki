# Reactによる業務の組み立て

**公開alpha.12で利用できます。** React本体とreact-reconcilerで業務サービスを実行します。

## 入口とJSX設定

`createContext`・`useContext`・`useState`等は`react`から、業務関数は`koyuki`から、rootと操作の登録は`koyuki/react-server`からimportします。JSXは`jsx: "react-jsx"`・`jsxImportSource: "react"`です。

## APIを選ぶ

- [createServerRoot](/reference/react-server/createServerRoot)：rootの設定、commit、操作の呼び出し、終了。
- [defineServerOperation](/reference/react-server/defineServerOperation)：JSX登録と呼び出しで共有する型付き操作宣言。
- [ServerOperation](/reference/react-server/ServerOperation)：文字列名を扱う低水準の登録コンポーネント。

通常は型付き宣言をコンポーネントへ登録し、同じ宣言をrootのexecuteへ渡します。

## 実行できる例

次は公開importで型検査・宣言生成・実行する元ソースです。純粋関数による金額検証とReact Contextの接続を示します。保存・認可の完備した経費システムではありません。

`react-server-domain.ts`：Reactに依存しない業務ルール。

<!-- example:react-server-domain -->

`react-server.tsx`：依存の供給と操作の登録・実行。

<!-- example:react-server -->

`submitForActor(actor, amount)`は教材の関数で、Koyukiの公開APIではありません。呼出しごとに操作者を固定したrootを構築し、操作のResultを返して終了します。DBへの保存は行いません。

## 寿命・保存・Effectの境界

共有rootのActorを要求ごとに書き換えると、並行要求の分離を壊します。この例ではrootの寿命を一つの操作者に限定しています。共有サービスでは要求のActorを操作入力や既存の要求別実行境界へ明示的に渡します。

renderやReact Effectの再実行を、承認や保存を実行するきっかけにしません。明示したハンドラーから既存のEffect実行を呼び、Repository・CAS・receipt・outboxの契約を維持します。この入口だけで再送や保存の原子性は保証されません。[保存と実行の契約](/reference/contracts)を参照してください。

構成とライフサイクルはReact、業務の実行制御はEffect、永続化はRepositoryが所有します。
