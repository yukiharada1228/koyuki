# Quick Start

Reactの関数コンポーネントとHooksで、画面のない業務サービスを構成します。公開alpha.12で試せます。


<aside class="learn-card">
<h2>このページで学ぶこと</h2>
<ul>
<li>状態と業務ルールを独立したTypeScript関数で表す</li>
<li>ResultとWorkflowで検証と状態遷移を合成する</li>
<li>Reactのprops・Context・Hooksで依存を組み立てる</li>
<li>同じ操作宣言をJSX登録と実行で共有する</li>
<li>保存・再送・通知を明示した境界へ接続する</li>
<li>rootの終了と配布パッケージの検証を行う</li>
</ul>
</aside>

## インストール

Node.js 26以上で、リポジトリのルートから実行します。現在の配布物を別プロジェクトへインストールします。

```sh
npm ci
npm run prepare:react:quick-start -- ../my-koyuki
cd ../my-koyuki
npm install
npm run check
npm test
npm start
```

生成先は上書きしません。このページに掲載する`react-server-domain.ts`と`react-server.tsx`が入り、`main.ts`から成功と業務エラーを試せます。`npm test`は成功・失敗・並行した操作者の分離を検査します。この最初の例はDBへ保存しません。SQLiteへの保存と再送は[予約サービス](/examples)で試せます。

## JSXの設定

```json
{"compilerOptions":{"strict":true,"jsx":"react-jsx","jsxImportSource":"react"}}
```

Contextを作る`createContext`やHookの`useContext`は`react`から、`workflow`・`ok`・`err`は`koyuki/core`からimportします。rootを作る`createServerRoot`と操作宣言の`defineServerOperation`は`koyuki/react-server`からimportします。次の実行例もこの入口を使います。

## 最初の業務操作

`react-server-domain.ts`：Reactに依存しない業務ルール。

<!-- example:react-server-domain -->

`react-server.tsx`：依存の供給と操作の登録・実行。

<!-- example:react-server -->

## 実行と終了

掲載例の`submitForActor("employee-1", 1200)`を呼ぶと、その操作者のrootを構築し、操作のResultを返します。成功なら申請済みの値、業務上の失敗なら`InvalidAmount`です。この例はDBへの保存を行いません。

renderAsyncは構成のcommitを待ち、executeはcommit済みのハンドラーを実行します。React stateの更新はReactがスケジュールします。finallyでunmountAsyncを呼び、rootの寿命を管理します。

[状態と純粋関数](/learn/domain)、[保存・再送・通知](/learn/persistence)、[実行できる予約サービス](/examples)へ進んでください。

## コードを編集して試す

以下のプレビューは現在の開発版の純粋な金額検証を実行します。永続化は予約サービスの検証で確認します。

## Challenges

課題を切り替えて、検証と状態遷移を試してください。ヒント・解答を見るだけでは編集は変更しません。別の課題へ移ると、その課題の初期コードから始まります。

<!-- challenges -->
