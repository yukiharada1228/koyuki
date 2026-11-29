# 追加仕様を受けた再確認（同じ独立AI試用）

初回STUDY.mdは変更していない。本記録は二人目の独立評価でも初見評価でもない。初回実装後に仕様を明確化して再確認した記録である。

## 受けた追加ヒント・仕様

親から受けた追加仕様は次の3点:

1. 取り下げ前状態のフィールド名はprevious。
2. 取り下げ理由は任意。trim後の空文字も許可。
3. previousはsubmitted/manager-approvedだけを、型と外部入力Schemaの双方で許可。

初回のsnapshot名・理由必須という選択をSDKの不具合とは扱わないとの説明を受けた。初回の曖昧さの指摘と今回の修正は分離する。

今回追加で読んだ資料は、許可された修正後docsのうち以下の2ページのみ:

- /var/folders/z3/yjrxg9l50tqbjjswt552m17c0000gn/T/koyuki-blind-authoring-cCsD4R/docs/learn/expenses-withdraw.md
- /var/folders/z3/yjrxg9l50tqbjjswt552m17c0000gn/T/koyuki-blind-authoring-cCsD4R/docs/reference/operation.md

withdraw教材のコード断片は今回は展開されていた。previousの名称とdefineOperation/Hook/表の接続をページ上で読めた。教材例はsubmittedだけを扱う簡略版なので、今回の固定仕様に合わせてmanager-approvedも含めた。リンク先の完成ソースやpatchにはアクセスしていない。上記以外の追加ヒントは受けていない。

## 最小限の変更

domain.ts:

- snapshotをpreviousへ変更。
- WithdrawableExpenseSchemaを追加。既存variantのsubmittedとmanager-approvedのSchemaだけを再利用し、previousの型と実行時のSchemaを限定。
- withdrawalReasonのminLengthと空白理由のReasonRequired分岐を除去。RequestSchemaには既に省略時の空文字既定値があり、そのまま利用。
- withdrawExpenseのエラー型注釈からReasonRequiredを除去。

application.tsxは変更不要。初回の操作宣言・共通Hook・登録表がそのまま新しいdomainの結果を扱えた。追加の手書き接続・型アサーション・anyは不要だった。

verify.tsx:

- previousの全体一致、独立性、入力非破壊を再検証。
- 空白理由・理由省略の両方が成功し、withdrawalReasonが空文字になることを検証。
- allowed previousのSchema受入れと、draft/returned/approved/withdrawnのSchema拒否を検証。
- previousの4種類の禁止状態は@ts-expect-errorでも型拒否を検証。エラーを隠すアサーションではなく、コンパイル時に期待する拒否の検査として使用。
- 初回の閾値境界、financeゲート保持、Provider並行分離、イベント、replayなども継続実行。

## 診断・再検証

初回と同じ `npx tsc` を実行すると、初回後に置かれた保守者検査maintainer-contract.tsxがtsconfigの `*.tsx` に含まれてしまい、そのファイルの診断が2件表示された。ファイル内容は開いていない。保守者検査は独立試用の参照・修正根拠にしていない。対象3ファイルを明示して切り離した。

ファイル指定の最初の実行ではTS7のTS5112（tsconfigがあるため--ignoreConfigが必要）が出た。以下で独立した提出物だけの型検査が成功した:

```sh
npx tsc --ignoreConfig --noEmit --strict --target ES2022 --module NodeNext --moduleResolution NodeNext --jsx react-jsx --jsxImportSource koyuki --lib ES2022,DOM domain.ts application.tsx verify.tsx
npx tsx verify.tsx
```

両方成功。実行出力:

```text
PASS: threshold routes, persisted finance gate, withdrawal rules/snapshot, shared table, concurrent Provider scopes, events, replay
```

出力ラベルのsnapshotは独立した過去状態という概念名で、保存フィールド名はpreviousへ修正済み。実DB契約の検証範囲は初回と同じく含まない。公開・pushはしていない。
