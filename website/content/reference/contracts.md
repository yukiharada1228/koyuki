# 保存・再送・失敗の契約

業務の成功、DBのcommit、要求の再送、外部通知の完了は異なる境界です。目的に合うAPIを選び、DBの原子性・認可・重複排除はRepositoryとadapterの契約に置きます。

## 1.xの互換性方針

1.0.0-rc.1で、次の1.0.0以降に維持する方針を確定しました。alphaへの遡及保証や安定版の公開を意味しません。

公開入口は`koyuki/core`・`koyuki`・`koyuki/react-server`・`koyuki/testing`です。[公開API一覧](/reference/catalog)の型・関数と、返されたオブジェクトの公開メソッドを対象にします。React中心の教材で省略したAction・Process等も、公開APIである限り互換性の対象です。

| 維持する契約 | 境界と条件 |
| --- | --- |
| 型を保った接続 | 操作の入力・成功・エラー型と、Workflowの接続を保つ。unknownの外部入力・ブランド付き業務IDは利用側が検証・定義する |
| Resultと失敗停止 | 同期Workflowは成功値を渡し、errで後続を止める。想定外のthrow/rejectを暗黙に業務エラーへ変えない |
| 構成と実行の分離 | JSXで業務ハンドラーを登録し、executeで呼ぶ。renderAsyncはReactのcommitと登録検査を待つが、業務I/Oの完了待ちではない |
| 一回の実行と保存 | 正常経路のmutationでsaveを一度呼び、失敗した前段の後は呼ばない。root.executeだけで保存や再送を追加しない |
| 要求とrootの寿命 | 開始済みの呼出しは元のハンドラーを保持し、unmount後の新規受付を拒否。共有Actorの上書きや外側の可変データを要求ごとに分離する責任は利用側にある |
| receiptによる再送 | foundではcommandを実行せず、missingではその呼出しで一度実行。明示した条件でのみ再照会し、commandを二回目に実行しない。DBのCASとreceipt原子性はRepositoryが保証する |
| 結果と観測の区別 | reportの公開構造と最終結果・attemptの区別を維持。Workflowのcapture例外と、Process/ReplayのobservationErrorsは異なる契約として保つ |
| 保存と通知の区別 | 原子的保存と配送を明示した構成では、保存失敗で配送せず、通知失敗でも保存済み成功を保持。自動配送や外部exactly-onceの保証ではない |

公開入口の削除、対応入力の縮小、入力・成功・エラー型や失敗・再送の意味の破壊的変更はmajorで扱います。既存の網羅的なエラー処理を壊すUnion分岐の追加や、対応環境の最低条件の引上げも対象です。互換な追加はminor、公開型・動作を保つ修正はpatchとします。型だけの修正を無条件にpatchとは扱いません。

操作・request・eventの安定名は永続化の意味を持つため、Symbolや自動採番へ置き換えません。一方、Error.messageの全文、stack trace、内部のEffect構成、診断用の表示書式は固定しません。公開のResultタグやreport・エラークラスの公開プロパティと、診断の文面を区別してください。

任意の関数の純粋性、業務順序・必要データ・配送先の自動推測、任意DBの原子性は約束しません。業務ルールとadapterの責任を明示した上で、以下の境界を組み立てます。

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
