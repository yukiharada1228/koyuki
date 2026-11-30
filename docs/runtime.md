# 実行基盤と依存

Reactとreact-reconcilerがコンポーネント・Context・Hooks・状態の更新・Effectの寿命を実行します。Koyukiはcommitされた業務操作をメモリー上の受付へ反映します。DOM・HTMLは生成しません。

業務関数はResultを返し、Effectが取得・計算・保存・失敗停止・実行記録を接続します。Reactの更新は業務のtransactionではありません。DBの原子性、競合、認証と通知の重複排除はadapterで実装します。

配布物はEffect 4.1.7、react-reconciler 0.34.0、Reactのpeer `^19.3.0`、型のためのStandard Schemaに依存します。Reactの動作確認は19.3.1、SQLiteの独立サンプルはNode.js 26で検証します。

構成を作るrenderと、要求を受けてハンドラーを実行するexecuteを分けます。renderAsyncとunmountAsyncはReactのcommitを待ち、passive Effectや外部の非同期処理の完了までは待ちません。開始済みの業務操作の完了待ちはHTTPなどのホストが所有します。

Domainは`koyuki/core`、Applicationは`koyuki`、React構成は`koyuki/react-server`を使用します。業務側の入口はReactランタイムを読み込みません。パッケージ自体の依存宣言と、個別の入口から実際に読み込むモジュールは区別します。

要求に結び付くActionの呼び出しは、既存の`action.ts`内で共有します。TargetとGroupは同じ内部adapterへ要求factoryを渡しますが、コマンドは呼び出しごとに作り、要求・操作者・保存contextを共通キャッシュへ置きません。操作名・decision・構成図・再送は各宣言側に残します。これはEffectを置き換える実行器でも、利用者が覚える追加APIでもありません。

React構成の実装は、公開の`react-server.ts`と内部の`react-host.ts`へ分けています。前者は型付き操作の定義・rootの寿命・commit済み登録へのdispatchを持ち、後者は既存react-reconcilerへ渡すhost設定とノード操作を持ちます。ReactのHook/再描画やEffectの業務実行を独自に作り直す分割ではありません。`koyuki/react-host`は公開importできず、業務側の入口は引き続きReactを読み込みません。
