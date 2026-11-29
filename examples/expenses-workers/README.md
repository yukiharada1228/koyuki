# 経費精算 — Hono / Workers / D1

**alpha.7公開候補のEffect版Koyukiを使うサンプル**。registryのalpha.6とは区別する。
業務関数は[domain.ts](domain.ts)、JSX・Hooksによる組み立ては[application.tsx](application.tsx)、HTTP境界は[worker.ts](worker.ts)。内部ソースimport、React、Node互換は不要。

## 配布物から試す

リポジトリのルートで実行する。

```sh
npm run test:expenses:workers
```

コアをpackし、別の一時プロジェクトにtarball・Hono・Valibot・Wranglerをインストールする。生成されたパスはログと`artifacts/expenses-workers-package-latest.txt`に残る。テストはローカルworkerdのHTTPからD1 bindingへ到達し、型検査・宣言生成も行う。Cloudflareへのデプロイやnpm公開はしない。

ソースの依存指定はalpha.7だが、npm公開前なので、このディレクトリで`npm install`しても取得できない。現時点では上記の生成済みtarballプロジェクトを使うこと。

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

## 操作の追加

```tsx
export const approval = expenseOperation('expense.approve.v1', approveExpense);

function ExpenseBusiness() {
  return <Fragment>
    <Operation operation={submission} />
    <Operation operation={approval} />
    <Operation operation={sendBack} />
  </Fragment>;
}
```

共通Resource・保存・再送設定はローカルの`expenseOperation`で共有する。フレームワークAPIを追加せず、同じ宣言オブジェクトで登録と呼出しを接続する。RepositoryとActorはProviderの範囲に閉じる。各HTTP要求で認証済みActorとD1 bindingを渡してApplicationを構築する。モジュール変数に操作者を保持しない。

Workflowは普通のTypeScript関数とResultから構成し、Applicationなしでも`submitExpense.run(loaded)`で呼べる。状態・権限・遷移・保存の原子性は業務側の責務。Koyukiは宣言をEffect上で実行し、型の接続、失敗停止、trace、再送照会と保存の順序を扱う。

## HTTP

`POST /expenses/:id/submit`、`/approve`、`/return`。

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
