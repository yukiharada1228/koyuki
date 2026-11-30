# サーバーで本物のReactを動かす

Context・Hooks・JSXはReact本体のものを使います。Koyukiはreact-reconcilerのhost rendererとして業務操作を登録・更新・解除します。独自のContextやJSX実行器はありません。

## 入口

`koyuki/core`はDomain用のResultとWorkflow、`koyuki`は業務処理の構築・実行、`koyuki/react-server`はReact rootと操作登録、`koyuki/testing`は試験支援を公開します。業務側の二つの入口はReactランタイムを読み込みません。JSXの設定は`react-jsx`、`jsxImportSource`は`react`です。

`defineServerOperation<Input, Output>(name)`で型付きの識別子を作り、Componentとexecuteで同じ識別子を共有します。同名の別定義への誤配送は拒否します。

executeは宣言オブジェクト専用です。外部の文字列名を扱う必要がある場合はexecuteByNameを明示し、unknown入力/結果の検証を境界へ置きます。通常のサンプルは宣言オブジェクトを使うため、この低水準APIを覚える必要はありません。

安定名は空文字・空白だけ・前後空白を拒否し、自動でtrimしません。名前の検査は宣言時またはコンポーネントの構成/更新時に行い、業務ハンドラーを実行しません。既存receiptのIDを変更する際の注意点は[移行ガイド](../website/content/reference/migration.md)を参照してください。

## ライフサイクル

createServerRootが状態と受付を所有します。renderAsyncで構成をcommitし、executeでその時点のハンドラーを呼び、unmountAsyncで受付を閉じます。Reactのkey・StrictMode・Suspense・Activity・Effectのsetup/cleanupを独自に模倣しません。

renderAsyncはcommit後の有効な操作名の重複も拒否します。拒否はcommitのrollbackではありません。正しい木へ置き換えるかrootを終了します。execute/listOperationsでもその時点の有効な登録を検査し、重複したまま業務ハンドラーへ配送しません。callback版renderは登録エラーをonErrorへ報告します。

共有rootのActorを要求のたびに書き換えません。操作者ごとのrootか、明示した要求入力で並行要求を分離します。アンマウント前に受け付けた操作は継続できます。

## 永続化するサンプル

[予約サービス](../examples/react-server-bookings/README.md)は、SQLiteのCAS・receipt・outbox、実HTTPの認証adapter、rollback、commit後の応答喪失、再起動、通知障害を検証します。

サンプルのBookingServiceはrepository・actor・notifyをpropsで受け取り、所有するrootへ他の部品と合成できます。内部のRepository/Actor Contextを公開して別サービスに依存させる構成ではありません。Koyukiの新しいDI APIではなく、通常のReact propsとContextを使います。

## 検証

`npm run test:react:server`は実Reactの状態更新・Context・key・StrictMode・Suspense・Activity・終了と、配布物の開発/本番実行を確認します。`npm run test:react:bookings`は別プロジェクトでDBとHTTPを検証します。

react-reconcilerは不安定なAPIのため対応版を固定します。React DOM固有のイベント・レイアウトや、任意のDBの原子性を保証するものではありません。
