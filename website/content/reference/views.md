# Query・View

## 読み取り

`defineQuery(name, { needs, select })`はResourceで取得して値を投影する読取操作です。`<Query query={query} />`で登録します。Operationの保存を省略してよいという汎用的な書込APIではありません。読み取りでも操作者・テナントの認可が必要です。入力とResourceのエラーから戻り型を推論します。

## 表示状態の宣言

`projection(operation, reduce?)`は保存結果からview用の状態へ反映する処理です。`refreshQuery(query, { input, on, reduce })`はどのイベントで何のQueryを再取得するかを明示します。送り先は自動推測しません。`defineView({ initial, operations, queries?, view })`はこれらを型検査し、Applicationの`start`でセッションを作ります。`ViewDefinition`・`ViewState`・`QueryStatus`は初期/実行中/失敗/例外/更新中を表します。

成功値に合わないreducer、Queryに合わない入力は拒否されます。通知や再取得の失敗で保存済み業務を未確定へ戻しません。外部イベントは永続inbox等で検証し、正しいスコープへ配送する必要があります。

## 完成例と制約

`src/experiments/react-business/dashboard.ts`と三業務の関連サンプルを、`npm run test:authoring:package`で公開importへ移して検証しています。Resourceの要求内共有は要求間キャッシュではありません。viewの更新とDBの原子的保存も別です。詳細な失敗契約は[実行契約](/reference/contracts)を参照してください。

<!-- api:signatures -->
