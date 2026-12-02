# 公開RCでの返金審査追加と仕様変更

公開 `koyuki@1.0.0-rc.1` を別プロジェクトへインストールし、新しい返金審査を追加した。全額返金のルールから、期限ごとの全額・部分・返金なしへ変更し、保存・再送・通知の契約を確認した。Koyuki本体・公開API・依存・既存返金経路は変更していない。

既存の管理者キャンセル・全額返金・プロセス再起動回復は、[以前の返金例](booking-refund.md)で実装済み。今回それを新しい実装成果と数えず、新しい事前審査とルール変更を追加した。

## 状態と境界

| 入力状態 | 操作 | 成功状態 | 失敗 |
| --- | --- | --- | --- |
| 未審査 | 管理者が審査 | 金額・適用ルール版を保持した審査済み | 権限・支払額・時刻・ルール不正 |
| 審査済み | 同じ要求を再送 | 保存済みの審査結果 | 入力不一致 |

- [domain.ts](../scripts/fixtures/rc-policy-study/domain.ts)：React・DB・時刻取得のない純粋な計算。金額は最小通貨単位の安全な整数、端数は切り捨てる。
- [app.tsx](../scripts/fixtures/rc-policy-study/app.tsx)：Context・カスタムHook・props・操作コンポーネントで構成。管理者の判定をreceipt参照より先に実施。
- [repository.ts](../scripts/fixtures/rc-policy-study/repository.ts)：審査結果と要求内容をreceiptとして同じ行へ保存し、outboxを同一SQLiteトランザクションへ保存。
- [study.test.tsx](../scripts/fixtures/rc-policy-study/study.test.tsx)：仕様変更、再送、拒否、ロールバック、通知失敗、再接続を実行。

これは信頼済みの内部入力を受ける審査操作であり、HTTPや実決済APIを追加したものではない。role・支払額・時刻は外部利用者の自己申告をそのまま使わず、認証・予約・支払の信頼できる境界から供給する。既存例のブランド付きID・入力検証を置き換える例ではない。サンプルDBの要求IDは一つの審査業務の名前空間であり、複数テナントの本番利用にはテナントを含む認証スコープが必要。

## 実装した書き方

```tsx
const full = {
  version: 'full-v1', fullRefundHours: 0,
  partialRefundHours: 0, partialPercent: 100,
} satisfies Policy;

await root.renderAsync(
  <RefundReviewService reviews={reviews} role="admin" policy={full} />
);
await root.execute(refundReview, input);
```

変更後も同じ部品を使う。

```tsx
const tiered = {
  version: 'tiered-v2', fullRefundHours: 48,
  partialRefundHours: 24, partialPercent: 50,
} satisfies Policy;

await root.renderAsync(
  <RefundReviewService reviews={reviews} role="admin" policy={tiered} />
);
```

開始36時間前・支払1201の条件では、変更前は1201、変更後の新しい審査は600になる。変更前に保存した要求の再送と、その配送待ちイベントは1201・full-v1のまま。保存済みの金額を配送時の最新ルールで再計算しない。審査の変更はpolicyの値とpropsだけで、Hook・操作登録・Repositoryの変更は0ファイル。実行可能な差分は同じテスト中の2つのrenderAsyncで確認する。

この審査は返金の実行ではない。既存の全額返金gatewayへ部分返金を流用しない。実決済へ接続するときは、保存済み審査の金額・安定キーを扱える決済adapterと、その事業者の契約が必要。

## 手書きで残ったものと書き心地

新規業務では、操作宣言1つ、Context1つ、カスタムHook1つ、操作を登録する部品1つ、Providerを持つ業務部品1つを記述した。操作名は宣言時の一箇所だけで、JSX登録・executeでは宣言オブジェクトを使用する。汎用dispatcher・独自ランナー・新APIは追加していない。

操作の入出力型は宣言境界の1組、Hookの入力型と戻り値型、Repositoryの入力・計算関数・戻り値型は明示した。`err('Forbidden')` と `err('InputMismatch')` が推論中にstringへ広がり、最初のコンパイルは失敗した。HookとRepositoryの戻り値に `ReturnType<Reviews['run']>` を付けると、既存のResult契約を保持したまま通った。any・無検証の型アサーション・skipLibCheckは追加していない。この2つの戻り値注釈は実際に必要だった負担として残す。仕様変更時の追加注釈は0。

審査の保存と通知の実行順序は業務側が明示する。今回の操作は保存済みResultを返し、outboxの `deliver` は明示的に実行する。通知失敗は失敗配列とpendingへ残り、保存済み成功を置き換えない。Koyukiが保存やoutboxを自動追加すると説明していない。

## 検証結果

```sh
node scripts/test-rc-policy-study.mjs
KOYUKI_PACKAGE_SPEC=koyuki@1.0.0-rc.1 node scripts/test-booking-alpha11-study.mjs
npm run check
git diff --check
```

新規consumerの証拠：`artifacts/rc-policy-consumer-AX6z5E/summary.json` と各ログ。

- npm registryのRC tarballを使用。lockのresolved URL・version・integrityを保存。ソース相対import・パスaliasなし。
- TS6.0.3/7.0.2 strictで型検査・宣言生成。生成d.tsだけを別clientへコピーし、成功・エラーの型、間違った入力とroleの拒否を検査。
- 2コンパイラ×開発/本番の4構成で各6テスト成功、skipなし。実行は生成JSを使用。
- 純粋計算の48/24時間の境界・端数・不正値。
- props変更後の新規審査、既存receipt・pendingイベントの金額固定。
- 権限拒否で既存receiptのlookupさえ実行しない。
- 保存失敗・receipt保存相当の途中失敗で審査行もoutboxもロールバック。業務Result失敗では保存・配送しない。
- 同一要求の並行呼出しは一回保存、同じ要求IDの入力変更は拒否。
- DB再接続後の再送では保存0回、既存金額を返しpending通知を回復。

既存予約・返金の証拠：`artifacts/booking-alpha11-consumer-o1zat8/consumer/evidence/validation-4aGJz5/result.json` と同ディレクトリのログ。公開RCを使い、TS6/7・生成宣言client・開発/本番で各29テストとデモが成功。保存失敗で返金しないこと、通知失敗からの再送、CAS、commit応答喪失、SIGKILL後の復旧などを従来の期待値で再検査した。

`npm run check` はビルド・本体型検査・配置/依存検査と16テストに成功。本体と公開型を変更していないため、全642テスト、Workers、ブラウザ、サイト回帰は今回再実行していない。前回RC公開時の成功と今回の成功を混同しない。新しいSQLite adapterの独立プロセス間競合、実決済、HTTP認証、全テナントの運用はこの追加試験の範囲外。通知はat-least-onceであり、受信側の冪等性なしにexactly-onceとはならない。

## 判断

今回の業務追加と仕様変更の範囲では、RC.2を必要とするKoyuki本体の不具合は見つからなかった。型注釈の負担はあるが境界に限定され、ルール変更で接続や注釈は増えなかった。新しい抽象APIを追加する根拠には足りない。

したがって、既存の[互換性・対応環境・公開ゲート](stable-release.md)の範囲で、1.0.0への昇格判断へ進むことを提案する。これは保守者AIによる実装・評価で、人間の初回利用や第三者本番運用の証拠ではない。今回の成果から任意の巨大業務や決済の安全性まで一般化しない。

1.0.0公開・npmタグ変更・pushは実施していない。変更は未コミットのまま保持する。
