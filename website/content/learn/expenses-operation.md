# 3. 取得・計算・保存を組み立てる

## 目的

既存Hookの返すload/saveと、独立した業務関数をOperationに渡す。

この章は公開alpha.8でも使えるAPIです。SDKの条件付きchildren拡張に依存しません。断片は同じ[完成ソース](/sources/expense-lesson.tsx)から取り込みます。単独のコピー用プログラムではありません。

## 変更コード

<!-- lesson:operations -->

共通Hookは[次章](/learn/expenses/scope)で説明します。単回取得はloadで十分です。依存した複数取得や要求内共有が必要になった場合に[Resource](/reference/operation)を使います。

## 実行方法と期待結果

リポジトリのルートで実行します。検証runnerは別プロジェクトに公開importだけの例を配置し、TS6/7・宣言生成・負例・実行を検査します。

```sh
npm run test:docs:examples
```

申請操作が一回保存されversionが2になる。

出力の目印：`stage 3: JSX / props / Hooks / Operation passed`。教材のstage番号は永続化段階だけ実DB試験へ分かれます。

[次へ](/learn/expenses/scope)
