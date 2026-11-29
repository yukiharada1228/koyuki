# 5. CASで競合を防ぐ

## 目的

読み取ったexpectedVersionを保存時に比較する。計算成功と保存成功を分ける。

この章は公開alpha.8でも使えるAPIです。SDKの条件付きchildren拡張に依存しません。断片は同じ[完成ソース](/sources/expense-lesson.tsx)から取り込みます。単独のコピー用プログラムではありません。

## 変更コード

<!-- lesson:cas -->

このメモリ実装のCASは単一isolate内だけの教材です。DB再接続・別プロセス・再送を保証しません。次章で原子的保存を導入します。

## 実行方法と期待結果

リポジトリのルートで実行します。検証runnerは別プロジェクトに公開importだけの例を配置し、TS6/7・宣言生成・負例・実行を検査します。

```sh
npm run test:docs:examples
```

古いversionの保存がConflictになり、新しい業務状態を書き潰さない。

出力の目印：`stage 5: stale save rejected`。教材のstage番号は永続化段階だけ実DB試験へ分かれます。

[次へ](/learn/expenses/delivery)
