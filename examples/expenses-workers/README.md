# 経費精算 — Hono / Workers / D1

**Koyuki alpha.8を使うサンプル**。カスタムHookの`useResources`はalpha.8で利用できる。
業務関数は[domain.ts](domain.ts)、JSX・Hooksによる組み立ては[application.tsx](application.tsx)、HTTP境界は[worker.ts](worker.ts)。内部ソースimport、React、Node互換は不要。

## 配布物から試す

リポジトリのルートで実行する。

```sh
npm run test:expenses:workers
```

コアをpackし、別の一時プロジェクトにtarball・Hono・Valibot・Wranglerをインストールする。生成されたパスはログと`artifacts/expenses-workers-package-latest.txt`に残る。テストはローカルworkerdのHTTPからD1 bindingへ到達し、型検査・宣言生成も行う。Cloudflareへのデプロイやnpm公開はしない。

上記コマンドは作業ツリーをpackしてインストールする。現在のソースを公開alpha.7へ直接接続しない。公開alpha.7を使う例は対応する`3a49b64`時点のコードを参照する。

## ローカルで手動操作する

上記の検証が生成したプロジェクトへ移動する。Node.js 26とnpmを使用する。

```sh
cd "$(cat /path/to/business-react-lab/artifacts/expenses-workers-package-latest.txt)"
npm run types
npm run check
npm run migrate
npm run migrate:notifications
npm run seed
# 強いランダムなAUTH_SECRETを.dev.varsへ設定してから起動
npm run dev
```

`dev`は経費と通知受信の二つのWorkerを起動する。seedは`demo-expense`（本人employee、上長manager）を一度だけ追加する。JWTは設定したissuer/audience/secretで既存の認証基盤から発行する。テスト自動実行ではランダムな秘密と短命のJWTを生成し、外部の認証基盤は使わない。手動操作例：

```sh
curl http://localhost:8787/expenses/demo-expense/submit \
  -H "Authorization: Bearer $EXPENSE_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"requestId":"demo-submit","expectedVersion":1}'
```

dev・両migration・seedは同じ`--persist-to .wrangler/state`を使う。特に通知側configの既定保存先は異なるので、この指定を外さない。

手動用のD1はWranglerのローカル状態、統合検査用のD1は一時プロジェクトの`d1-state`へ保存するため、それぞれ分離している。検証用probe・faultファイルは本番の`worker.ts`から参照しない。

## 操作の追加と二段階承認

```tsx
export const financeApproval = defineOperation('expense.finance-approve.v1', operation => ({
  ...useExpenseChange(operation), execute: financeApproveExpense,
}));
```

共通Resource・保存・再送は普通のカスタムHookで共有する。部署の方針は`<ExpenseBusiness policy={policy} />`のpropsとProviderから供給する。Workerのデモ設定は10万円以上を上長承認→経理承認とし、経理は認証済みID `finance`に限る。本人・上長による経理承認、指定外の操作者、承認順序の省略を拒否する。

申請時にルートを保存するため、申請後に部署設定を変えても経理承認を省略できない。Workflowは`submitExpense.run({ loaded, policy })`のようにApplicationなしでも呼べる。[状態遷移・AI試用・破壊的変更と検証](../../docs/expense-dual-approval-study.md)を参照。

この版は`submitted.route`と`approved.approval`が必須。操作はsubmit/approve/returnのv2、新規finance-approveはv1、イベントは`expense.changed.v2`。暗黙の自動移行は行わない。既存DBを更新するときは、末尾の停止移行手順に従いコピーから試す。以前のローカルDBを削除しない。

## HTTP

`POST /expenses/:id/submit`、`/approve`、`/finance-approve`、`/return`。

```json
{"requestId":"submit-123","expectedVersion":1}
```

差し戻しでは`reason`も指定する。IDはURLから取得し、本文の`actor`・`id`など余分なフィールドを拒否する。4KiBの上限を設ける。Valibotで未知の入力を検証し、ExpenseId・ActorIdを異なるブランド型へ変換する。無検証の型アサーションは使わない。

Authorizationは`Bearer <JWT>`。HS256の署名、期限、issuer、audienceを検証し、`sub`からActorを作る。JWTを発行する認証基盤はこのサンプルの外。`AUTH_SECRET`は強いランダムな秘密を`.dev.vars`へ設定する（共有・コミットしない）。`JWT_ISSUER`と`JWT_AUDIENCE`はwrangler.jsoncで定義する。サービスを本番へ接続する場合は既存の認証基盤に合わせてこの境界を変更する。

| 結果 | HTTP |
|---|---|
| committed / replayed | 200 |
| 入力不正 / 未認証 / 権限なし / 対象なし | 400 / 401 / 403 / 404 |
| 古い版・不正な状態・requestId再利用の不一致 | 409 |
| 差し戻し理由なし | 422 |
| 保存不可 / ストレージ破損・想定外の例外 | 503 / 500 |

## D1の保存契約

[migrations/0001_expenses.sql](migrations/0001_expenses.sql)のreceipt INSERTとtriggerが一つの原子的な保存を構成する。

1. `expectedVersion`で経費をCAS更新。
2. 更新数が1でなければ`RAISE(ABORT)`。
3. outboxを保存。
4. `(actor, request_id)`で一意なreceiptを保存。

どこで失敗しても、更新・receipt・outboxを全体でロールバックする。重複要求の敗者はreceiptを読み直し、同じ操作・入力なら過去の結果、不一致ならIdempotencyConflictを返す。operation名、版、ID、理由を比較し、過去のrequestIdを別操作に使い回せない。receiptは現在の経費ではなく保存時点の結果を保持する。

保存後の応答消失でもreceiptが読めれば回復する。receipt自体が読めない場合の`StorageUnavailable`（503）は「未処理」を意味しない。**同じrequestId・入力**で再送する。別のrequestIdでやり直すと、別業務として扱われる。

SQL triggerはこのD1アダプターの実装であり、EffectがDBの原子性を提供するわけではない。D1の任意のtransaction callbackや`BEGIN`を前提にしない。DBに直接書く管理処理もこの契約を守る必要がある。receipt保持期限・移行・マルチテナント境界は本番システムで別途決める。

## 通知

commit後にoutboxを最大20件送る。`NOTIFICATIONS`は通知サービスのbinding。[通知受信Worker](notifications/README.md)が別のD1へ受信記録と通知レコードを保存する。`npm run dev`で二Workerを起動でき、統合検査でも実際の受信Workerへサービスbinding経由で接続する。外部サービスへは接続しない。通知先が停止しても経費結果は成功のまま`notification: pending`になる。

通知失敗は保存済み結果を失敗へ変えない。5分ごとのscheduled handler、または後続の成功要求・再送が残りを再配送する。配送は**at least once**であり、並行drainや送信後の応答消失で重複し得る。受信側は`Idempotency-Key`を永続的に重複排除する必要がある。厳密な一回配送、順序保証、lease、バックオフ、dead letter管理は実装していない。

## 開発・実運用の境界

`wrangler types`でEnv・D1・サービスbindingの型を生成する。DOM型やNode型、skipLibCheckを足して通していない。D1 IDはローカル検証用のplaceholder。本番のDB作成・認証基盤・通知サービス設定・デプロイは行っていない。

テストで確認するもの：三操作、認証・入力拒否、型推論、CAS競合、同時重複要求、入力／操作不一致、receipt保存失敗の全体rollback、通知失敗、再送、workerd再起動後の復元。D1保存完了後の応答消失とreceipt照会失敗をテスト専用に注入し、scheduled handlerでの再配送・受信側の並行重複排除まで確認する。実際のクラウドD1の障害・リージョン障害を再現したものではない。

[検証記録](../../docs/expenses-workers-validation.md)。

[D1 batchとトランザクション](https://developers.cloudflare.com/d1/worker-api/d1-database/)、[D1 SQL](https://developers.cloudflare.com/d1/sql-api/sql-statements/)、[Hono JWT](https://hono.dev/docs/helpers/jwt)を参照。

## 旧DBの停止移行（alpha.8公開後の追加実装）

作業ツリーには旧状態の変換、v1 receipt回復、v1/v2受信を追加した。npmのalpha.8本体の変更ではない。[バックアップ・移行・復元・切替手順](../../docs/expense-upgrade-runbook.md)に従い、最初はDBコピーで検証する。`npm run test:expenses:upgrade:package`はリポジトリのルートから実行する。
