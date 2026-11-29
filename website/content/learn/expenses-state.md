# 1. 状態と純粋関数

## 目的

状態Unionに承認者を必須にし、入力を変更せずResultで申請結果を返す。

この章は公開alpha.8でも使えるAPIです。SDKの条件付きchildren拡張に依存しません。断片は同じ[完成ソース](/sources/expense-lesson.tsx)から取り込みます。単独のコピー用プログラムではありません。

## 変更コード

<!-- lesson:domain -->

## 実行方法と期待結果

リポジトリのルートで実行します。検証runnerは別プロジェクトに公開importだけの例を配置し、TS6/7・宣言生成・負例・実行を検査します。

```sh
npm run test:docs:examples
```

Applicationなしのrunでdraft→submittedになり、元のdraftが維持される。

出力の目印：`stage 1: independent domain passed`。教材のstage番号は永続化段階だけ実DB試験へ分かれます。

[次へ](/learn/expenses/workflow)
