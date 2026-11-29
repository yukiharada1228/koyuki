# 2. 業務ルールを合成する

## 目的

認可と承認遷移をつなぐ。前段の失敗を自分でif連結しない。

この章は公開alpha.8でも使えるAPIです。SDKの条件付きchildren拡張に依存しません。断片は同じ[完成ソース](/sources/expense-lesson.tsx)から取り込みます。単独のコピー用プログラムではありません。

## 変更コード

<!-- lesson:workflow -->

## 実行方法と期待結果

リポジトリのルートで実行します。検証runnerは別プロジェクトに公開importだけの例を配置し、TS6/7・宣言生成・負例・実行を検査します。

```sh
npm run test:docs:examples
```

本人による自己承認はForbidden。後段は実行しない。

出力の目印：`stage 2: workflow authorization passed`。教材のstage番号は永続化段階だけ実DB試験へ分かれます。

[次へ](/learn/expenses/operation)
