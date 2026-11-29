# 7. 取り下げを追加する

## 目的

submittedの本人だけがwithdrawnへ移せる操作を追加する。状態・認可を純粋関数へ書き、同じ一覧へ登録する。

この章は公開alpha.8でも使えるAPIです。SDKの条件付きchildren拡張に依存しません。断片は同じ[完成ソース](/sources/expense-lesson.tsx)から取り込みます。単独のコピー用プログラムではありません。

## 変更コード

<!-- lesson:withdrawal -->

<!-- lesson:components -->

新しい宣言をexpenseOperationsへ一度加えます。ホストはselectOperation(action)を使い、別のswitchや登録一覧を持ちません。実業務の変更差分は[取り下げpatch](/sources/withdrawal.patch)です。

## 実行方法と期待結果

リポジトリのルートで実行します。検証runnerは別プロジェクトに公開importだけの例を配置し、TS6/7・宣言生成・負例・実行を検査します。

```sh
npm run test:docs:examples
```

withdrawのHTTP選択とJSX登録が同じ一覧を参照し、取り下げ前の状態を保持したwithdrawnと内部ルールtraceが得られる。

出力の目印：`stage 7: withdrawal / shared table / trace passed`。教材のstage番号は永続化段階だけ実DB試験へ分かれます。

メモリ教材の型検査だけでは永続化の正しさを証明できません。最終確認として`npm run test:expenses:withdrawal:package`も実行してください。固定の公開alpha.8、Workers専用型、ローカルworkerd/D1、操作者・入力・保存先の分離、通知障害、trace・capture、競合と再送を試験します。[試用記録](/records/expense-withdrawal-study.md)に対応付けています。

[次へ](/examples)
