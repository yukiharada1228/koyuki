# 保存・再送・失敗の契約

業務の成功、DBのcommit、要求の再送、外部通知の完了は異なる境界です。目的に合うAPIを選び、DBの原子性・認可・重複排除はRepositoryとadapterの契約に置きます。

## APIを選ぶ

| 目的 | API・説明 | 接続先が保証すること |
| --- | --- | --- |
| 同じ要求の保存結果を再利用する | [withReplay](/reference/contracts/withReplay) | 安定した要求ID、入力の一致、状態とreceiptの原子的保存 |
| 成功時のcommitと失敗時のrollbackを構成する | [Transaction境界](/reference/contracts/transactions) | 接続の寿命、CAS、実DBのcommit/rollback |
| 明示した監査メタデータを構成する | [auditRecord](/reference/contracts/auditRecord) | 認証済み操作者、時刻、業務更新との原子的保存 |
| 安全な失敗だけ回数を制限して試す | [retryEffect](/reference/contracts/retryEffect) | 未適用または冪等である根拠 |
| 業務結果と診断を分けて記録する | [traceとcapture](/reference/contracts/observation) | 記録する値の選択、秘密情報の除外 |

## 永続再送

[withReplay](/reference/contracts/withReplay)はreceiptを照会し、必要な場合だけcommandを一度実行します。応答不明や競合後に再照会する条件も明示します。コマンドを自動で二回目に実行するAPIではありません。

同時要求の両方がmissingを読んでも、業務更新を一回にするのはDBのCAS・一意制約・状態とreceiptの原子的保存です。認可をreceipt照会より先に行う必要がある場合は、その外側へ境界を構成します。

## transactionとCAS

[createSyncTransactionとinTransaction](/reference/contracts/transactions)は利用者のdriver/hostへ処理を接続します。commitの応答が不明な場合は、例外だけから未保存と判断せず、接続とreceiptから確認します。ReactのcommitはDB transactionではありません。

### 保存成功と通知失敗を分ける

[経費のD1教材](/learn/persistence)は状態・receipt・outboxを一回のDB更新で保存し、保存成功後に配送します。保存失敗時は配送を始めません。通知やack保存だけが失敗した場合は業務成功を保持し、配送失敗を別に返します。この配送方針は教材のRepositoryとHookで構成しており、withReplayへ通知先を自動登録するAPIではありません。

受信後にackだけが失われると同じevent.idが再配送されます。受信側の重複排除、保留分の再配送、lease・期限・保持期間は運用するadapter側で決めます。ReactのcommitやEffectの成功だけで、DBと外部通知のexactly-onceを保証するものではありません。


## 実行記録と中断

[traceとcapture](/reference/contracts/observation)は業務実行の診断です。[retryEffect](/reference/contracts/retryEffect)は安全条件を明示した失敗だけを再試行し、進行中の非協調的I/Oそのものは止められません。Reactのアンマウントだけで、開始済みの保存を取り消したり完了まで待ったりしません。

実際の保存・再送・通知を含む構成は[経費教材](/learn/persistence)、rootの受付と寿命は[Reactのライフサイクル](/reference/react-server/createServerRoot)を参照してください。
