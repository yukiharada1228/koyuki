# 4. JSX・Context・Hooksの範囲

## 目的

Repositoryと認証済み操作者を要求ごとのProviderへ渡す。通常Hookで取得・保存の設定を共有する。

この章は公開alpha.8でも使えるAPIです。SDKの条件付きchildren拡張に依存しません。断片は同じ[完成ソース](/sources/expense-lesson.tsx)から取り込みます。単独のコピー用プログラムではありません。

## 変更コード

<!-- lesson:hooks -->

<!-- lesson:components -->

リクエストボディのactorは信用せず、ホストで検証したJWT等から供給します。この教材では操作者ごとにApplicationを構築します。共有Providerを書き換えません。検証済みIDへの変換は実業務のdomain.tsのValibot Schemaを参照してください。教材のstring IDは説明用です。

## 実行方法と期待結果

リポジトリのルートで実行します。検証runnerは別プロジェクトに公開importだけの例を配置し、TS6/7・宣言生成・負例・実行を検査します。

```sh
npm run test:docs:examples
```

employeeは承認不可、同じRepositoryを使うmanagerのApplicationでは承認可能。

出力の目印：`stage 4: actor scope passed`。教材のstage番号は永続化段階だけ実DB試験へ分かれます。

[次へ](/learn/expenses/save)
