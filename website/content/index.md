<div class="home-hero">
<svg class="hero-symbol" width="112" height="112" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width=".9" stroke-linecap="round" aria-hidden="true"><path d="M12 2v20M3.34 7l17.32 10M3.34 17 20.66 7M9 4l3 3 3-3M9 20l3-3 3 3M4 10l4-1-1-4m13 9-4 1 1 4M7 19l1-4-4-1m13-9-1 4 4 1"/></svg>
<h1 tabindex="-1">Koyuki</h1>
<p class="hero-tagline">Reactで、業務を組み立てる</p>
<div class="hero-actions"><a href="/learn">Learn Koyuki</a><a href="/reference">API Reference</a></div>
</div>

<section class="home-section">

## 純粋な関数で、業務を表す

状態を型にし、検証と遷移を小さな関数へ分けます。Workflowは成功値を次へ渡し、失敗したら止まります。業務ルールはReactもDBも使わずに試せます。

<div class="home-workbench-frame">
<div class="home-workbench">

<!-- example:react-server-domain -->

<div class="home-demo" data-home-demo="domain"></div>
</div>
</div>

この例は入力を書き換えず、申請済みの新しい値を返します。同じWorkflowを単体テストや別の業務部品から呼び、検証と遷移を再利用できます。

[状態と純粋関数から学ぶ](/learn/domain)

</section>

<section class="home-section">

## 慣れたJSXで、業務を組み立てる

コンポーネント、props、Context、カスタムHooksは本物のReactです。画面の代わりに型付きの業務操作を登録し、同じ宣言オブジェクトで呼び出します。

<div class="home-workbench-frame">
<div class="home-workbench">

<!-- example:react-server -->

<div class="home-demo" data-home-demo="react"></div>
</div>
</div>

`renderAsync`で操作の登録をcommitし、`execute`で業務関数を呼び出します。操作者はProviderから受け取り、ハンドラーへ閉じ込めます。申請を始めるタイミングを、部品の再描画から分けて管理できます。

[部品・Context・Hooksを使う](/learn/react)

</section>

<section class="home-section">

## 境界を、部品にまとめる

Repositoryと操作者をpropsから受け取り、Providerで必要な範囲へ供給します。共通の取得・保存・再送はカスタムHookにまとめ、業務ルールから分けます。

<div class="home-workbench-frame">
<div class="home-workbench">

<!-- example:expense-policy -->

<div class="home-demo" data-home-demo="policy"></div>
</div>
</div>

上限を2,000円にすると3,000円の経費は拒否され、保存しません。5,000円へ変えてもう一度実行すると承認します。毎回、新しいメモリ上の教材データを使います。

[経費の三操作を組み立てる](/learn/expense-workflow)

</section>

<section class="home-section">

## 保存と再送を接続する

Effectが処理の順序と失敗停止を実行します。RepositoryはCAS・receipt・outboxを所有します。同じ要求の再送でも、保存済みの応答を返す契約をアプリで定義します。

<div class="home-workbench-frame">
<div class="home-workbench">

<!-- example:expense-lesson -->

<div class="home-demo" data-home-demo="replay"></div>
</div>
</div>

この例はメモリ上で四回の変更と同じ要求の再送を試します。永続性や外部通知のexactly-onceを示すものではありません。

[保存・再送・通知の境界を学ぶ](/learn/persistence)

</section>

<section class="home-section">

## 実行を追う

Workflow内部のルールをtraceで確認し、失敗した場所を調べます。宣言の構成図と実際の実行記録を区別し、業務関数を単独でも検証できます。

<div class="home-workbench-frame">
<div class="home-workbench">

<!-- example:expense-inspection -->

<div class="home-demo" data-home-demo="inspection"></div>
</div>
</div>

同じ提出済み経費を、上長と本人で試します。[教材データのソース](/sources/expense-inspection-example.ts)も確認できます。業務関数の検証・遷移を一度実行し、保存は行いません。

[traceとcaptureの使い方を学ぶ](/reference/contracts/observation)

[Result・例外境界](/reference/result)、[実行と保存の契約](/reference/contracts)、[検証の道具](/reference/tooling)へ進めます。

</section>

<section class="home-section">

## 使う場所に合わせて、接続する

業務の核はReactなしでも呼べます。HTTPとDBはadapterの境界に置き、実行環境に合わせて選びます。実行順序や配送先を、任意の関数から自動推測する仕組みではありません。

<div class="home-features">
<div><h3>Node.jsとSQLite</h3><p>予約取消・CAS・再送・通知を、独立したアプリで試せます。</p><a href="/examples">予約サービスを動かす</a></div>
<div><h3>WorkersとD1</h3><p>Node互換を無効にしたローカルworkerdとD1で、保存・回復を検証しています。</p><a href="/reference/workers">Workersの検証範囲</a></div>
<div><h3>純粋な業務関数</h3><p>状態のUnionと関数から始め、ReactとI/Oを後から接続できます。</p><a href="/reference">API Reference</a></div>
</div>

</section>

<section class="home-section home-start">

## 小さな業務から、始めよう

金額の検証から、部品化、申請・承認・取り下げ、永続保存へ。実行できる同じソースを使い、段階的に学べます。基本例は公開alpha.12で試せます。未公開の修正は移行ガイドで確認してください。

<div class="hero-actions"><a href="/learn">Learn Koyuki</a><a href="/examples">実行できる例</a></div>

</section>
