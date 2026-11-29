# alpha.8への移行

2026-11-29。alpha.8をnpmのalphaタグで公開済み。この文書はalpha.7からalpha.8への変更と、経費サンプルの更新方針を定める。ライブラリの更新と、アプリケーションDBの更新は別の作業である。Koyukiが利用者のDBを自動移行することはない。

## ライブラリの変更

- JSX・Hooks・Context等のimportを`koyuki/experimental`から`koyuki`へ変更する。旧サブパスは削除し、互換aliasは用意しない。`koyuki/testing`は引き続きテスト専用。
- 推奨設定は`jsx: "react-jsx"`と`jsxImportSource: "koyuki"`。各ファイルの`@jsx h`と不要になった`h` importを外す。開発変換は`react-jsxdev`も利用できる。
- `useResources`をカスタムHookから使い、取得・保存・再送設定を再利用できる。`defineOperation`のfactory引数から安定した操作名を受け取れる。既存の業務上の意味を変えない操作は、import変更だけを理由に改名しない。
- `execute` / `executeDetailed`は、実行時に選んだ操作の成功・失敗型をUnionとして保つ。入力は全候補が受け取れる型にする。操作と入力の組を分岐で絞る必要がある場合もある。

```json
{ "compilerOptions": { "jsx": "react-jsx", "jsxImportSource": "koyuki" } }
```

通常の純粋関数・Result・WorkflowをEffect型へ書き換える必要はない。Hooksは構成時の依存取得であり、Reactの再描画・状態保持を提供するものではない。詳細は[組み立て方](react-authoring-ergonomics.md)。

## 経費サンプルの変更

これはKoyuki全体の保存形式ではなく、`examples/expenses-workers`の業務モデルの変更である。

| 対象 | alpha.7 | 新サンプル |
| --- | --- | --- |
| submitted | 承認ルートなし | `route`必須 |
| approved | `approvedBy`のみ | `approvedBy`と`approval`必須 |
| 上長承認後 | 常にapproved | 二段階ならmanager-approved |
| 申請・上長承認・差し戻し | expense.submit/approve/return.v1 | 各v2 |
| 経理承認 | なし | expense.finance-approve.v1 |
| イベント | expense.changed.v1 | expense.changed.v2 |

draft / returnedの既知フィールドは引き継げるが、新スキーマはstrictである。旧実装が保存した未知フィールドを黙って削除しない。サンプルのHTTPパスは変わらず、`/approve`の成功を最終承認と仮定しているクライアントは、返却状態を判定するよう変更する。

## 採用する更新方針

**新規の独立DBで試す手順を提供し、既存DBへの無停止・自動アップグレードは今回の提供範囲に含めない。** 新規DBでも旧データを捨ててよいという意味ではない。既存の`.wrangler/state`を消したり、同じDBへseedを再適用して開始したりしない。新しい作業ディレクトリ・別の永続化先・別DBで試す。

既存データを維持して更新する場合は、以下の停止を伴う切替をアプリケーション側で実装・検証する。現時点のサンプルだけでその更新が完成しているとは扱わない。

1. alpha.7のソース・配布物・設定・DBと通知DBのバックアップを確保し、コピーから復元できることを確認する。ライブラリ版だけではアプリケーションの挙動を固定できない。
2. 旧版の書込み受付を停止し、処理中要求が完了するまで待つ。応答が不明な要求は元のactor/requestId/入力でreceiptを照会する。新requestIdを発行してやり直さない。
3. 旧受信Workerと旧outbox配送を維持し、v1の未配送イベントをdrainする。送信成功だけではなくoutboxのdelivered=1を確認する。配送応答喪失後の再配送も旧inboxで重複排除する。到達できない受信先が残る間は切り替えない。
4. [読取り専用SQL](../examples/expenses-workers/upgrade/preflight.sql)で状態・receipt・イベントを棚卸しする。空の結果は全件検証の代わりにならない。DB値のID/version整合、未知状態・未知フィールドを別途スキーマで検証する。
5. **現在状態だけ**を移行する。旧submittedにはmanager-onlyのroute、旧approvedにはmanager-onlyのapprovalを追加する。id/version/承認者を維持する。金額だけを根拠に過去の申請へ経理承認を追加しない。draft/returnedは既知の意味を保ち、新たな申請時に部署方針を選ぶ。変換はバックアップ上で全行検査してから、書込み停止下の原子的なDB更新として実装する。
6. receipt、receipt内events、outbox、inboxの既存内容とIDは変更しない。新形式にそろえるためのJSON再保存・fingerprint再計算もしない。新旧のreceiptを同じ型で復元しない。
7. 旧要求の再送を扱う、認証・認可付きの**読取り専用v1回復経路**を維持する。actor/requestId/operation/fingerprintが一致したときだけ、元のv1結果を返す。missing・入力不一致・利用不能は明確に区別し、v2書込みへフォールバックしない。旧receiptと同じactor/requestIdをv2へ送った場合はIdempotencyConflictを維持する。v1経路は旧書込みを再開する入口にしない。
8. 旧v1配送先を保持したうえでv2受信・送信を有効にする。v2は新しいイベントIDを使う。同じIDでtypeやpayloadを変えて再送しない。新規要求はv2、既存要求の再送は元のプロトコルとする。クライアントにはその切替と旧再送窓口を明示する。

旧receiptの回復経路とDB変換は**未実装**。このため既存DBを新コードにそのまま接続することは、現段階のサポートされた移行方法ではない。v1 outboxが残ったままv2専用受信先へ切り替えると、先頭の失敗で後続の配送も止まり得る。

## ロールバックと保持

v2の書込み開始前は、停止下でバックアップ復元と旧版の再開を試せる。ただしdrain済みイベントを再配送しても副作用が増えないよう、通知inboxを巻き戻さず保持する方針を復元試験で確認する。

v2の書込み開始後は、旧コードの再配置だけでは戻せない。manager-approvedを旧モデルで読むことも、二段階の承認実績を一段階へ潰すこともできない。新規書込みを停止し、receipt/outbox/inboxを保った前進修復を基本とする。バックアップへ戻すなら、その後の確定業務を失うため、業務上の照合・再入力・配送の扱いを別途決める。

receiptとinboxの保持期間を勝手に短縮しない。保持期限を設ける場合は、期限切れrequestIdが「未処理」と誤認されない外部契約・受付拒否を先に実装する。

## リリース判定

- 新規DBサンプル：配布物のTS6/7、宣言consumer、二段階承認、ローカルD1の15群と二Worker CLIを検証済み。根拠は[二段階承認の記録](expense-dual-approval-study.md)。
- 既存DB更新：変換、v1回復窓口、混在配送、停止・復元の統合試験は未実施。公開時にもこの制約を明記する。既存DBの自動アップグレード対応とは宣伝しない。
- この文書のpreflight SQLは状態の棚卸しであり、業務スキーマの検証や移行完了の証明ではない。
- alpha.8は版更新・候補tarball・全8ジョブのCI成功後に公開した。[公開記録](releases/0.1.0-alpha.8.md)を参照。既存DBへの移行対応が完了したという意味ではない。

棚卸しSQLの回帰検査は`npm run test:expenses:upgrade`。SQLiteの読取り専用モードで旧/新状態の分類、ID/version不一致、v1/v2 receiptと配送状態の件数、既存値の不変性、テーブル不足時の失敗を3件で確認する。これはローカルSQLiteでの検査であり、既存D1の移行試験ではない。
