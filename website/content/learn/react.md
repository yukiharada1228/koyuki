# 部品・Context・Hooks

[状態と純粋関数](/learn/domain)で書いた業務ルールを、Reactの部品で実行環境へ接続します。コンポーネントが返すのは業務操作の登録です。HTMLは生成しません。

## まず関数を独立させる

次の例の`submit`は、金額を検証し、申請済みの状態を作るWorkflowです。ContextもDBも必要とせず、`submit.run({ amount: 1200, actor: "employee-1" })`だけで呼べます。失敗時は`InvalidAmount`を返します。React側のハンドラーはContextから得た操作者を入力へ加えるだけで、状態遷移を実装しません。Reactはこの業務ルールの意味を決めません。

## propsで構成し、Contextで共有する

`ExpenseService`は操作者をpropsで受け取り、`Actor.Provider`で配下の部品へ供給します。`Expenses`が深い位置にあっても、途中の部品すべてへ操作者を渡す必要はありません。

`useActor`は普通のカスタムHookです。Contextを読み、Providerがない構成を拒否します。Koyuki専用の依存注入APIを覚える必要はありません。HooksはコンポーネントかカスタムHookのトップレベルで呼び、`onExecute`の中では呼びません。

<aside class="callout note" aria-label="Hooksの注意点">
<h3>Note</h3>
<div class="callout-body">
<p>Hookで依存を取得してから、通常の関数をハンドラーとして返します。<code>onExecute</code>はReactがレンダーする関数ではないため、その中でHookを呼べません。</p>
</div>
</aside>

## 操作を登録し、明示的に実行する

`submission`は入力と戻り値の型を持つ宣言です。`submission.Component`で登録し、同じオブジェクトを`app.execute`へ渡します。操作名を別の文字列として入力し直しません。

`onExecute`は呼び出された時点で業務関数を実行します。コンポーネントのrenderやReact Effectに保存処理を書かないでください。StrictModeや再描画による評価と、業務操作の実行を分けます。

`react-server-domain.ts`：Reactに依存しない業務ルール。

<!-- example:react-server-domain -->

`react-server.tsx`：依存の供給と操作の登録・実行。

<!-- example:react-server -->

## rootの共有範囲を決める

`submitForActor(actor, amount)`は一回の呼出しごとに、その操作者のrootを構築してResultを返す普通の非同期関数です。検証用のassertionやテスト用のAPIを、利用側へ持ち込む必要はありません。`finally`でアンマウントし、新しい操作の受付を終了します。アンマウントだけでは開始済みのI/Oの終了待ちや中断を保証しません。

共有rootのProviderをリクエストごとに書き換える方法は使いません。並行要求があるサービスでは、認証境界で得た操作者をハンドラーの入力へ明示的に渡すなど、要求ごとの分離が必要です。Contextは認証そのものでも、DBの永続領域でもありません。

<aside class="callout pitfall" aria-label="操作者の分離に関する落とし穴">
<h3>Pitfall</h3>
<div class="callout-body">
<p>共有rootを「現在のユーザー」へ書き換えてから実行すると、別の要求の操作者を使う危険があります。認証した値は、操作者ごとのrootか明示的な要求入力に閉じ込めます。ReactのContextは認証や要求の分離を自動で保証しません。</p>
</div>
</aside>

<details class="deep-dive">
<summary>
<span class="deep-dive-label">Deep Dive</span>
<h4 id="root-scope" tabindex="-1">操作者別にrootを分ける理由</h4>
<span data-details-control></span>
</summary>
<div id="root-scope-body" data-details-body>
<p>操作は、その時点でcommitされているハンドラーを実行します。同じrootのProviderを要求A、要求Bの順に更新しても、AのexecuteとBのcommitを一つの要求として関連付ける仕組みにはなりません。</p>
<p>この教材では操作者ごとにrootを所有し、終了時にfinallyでアンマウントします。大規模なHTTPサービスでは、認証済みの操作者を要求入力に持たせる構成も選べます。その場合も入力を利用者が自由に指定する認証情報として信用せず、認証境界で構築します。</p>
<p>アンマウントは新しい操作の受付を閉じます。開始済みのDB処理の中断、終了待ち、ロールバックを意味しません。保存とreceiptの原子性はRepository側の契約です。</p>
</div>
</details>

## 試して確かめる

1. 金額を`-1`にして、保存処理を追加せず業務エラーが返ることを確かめます。
2. `ExpenseService`のactorを変更し、成功結果のactorが変わることを確かめます。
3. 入力のamountを文字列に変更し、実行する前に型検査が拒否することを確かめます。

掲載例は配布パッケージの公開importから、TypeScript 6/7、生成した宣言ファイル、実行まで検査しています。これはAIによる検証で、初見のReact経験者による使いやすさ評価とは区別します。

## Recap

- 純粋な業務関数は、Reactの外でも同じ入力で呼べます。
- propsで依存を受け取り、ContextとカスタムHookで部品の内側へ供給します。
- 同じ操作宣言をJSX登録とexecuteで共有します。
- レンダーと業務の実行は別です。保存は明示的な操作から行います。
- 操作者のスコープとrootの終了はアプリケーションで決めます。

次は[申請・承認・取り下げ](/learn/expense-workflow)で複数の操作へ広げ、[保存・再送・通知](/learn/persistence)で永続化の境界を確認します。詳しいAPIの契約は[Reactの構成と操作](/reference/react-server)を参照してください。
