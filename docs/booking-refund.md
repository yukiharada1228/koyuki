# 保存済みキャンセルから返金を要求する

予約の業務ルールを通過してキャンセルを保存した後、そのoutboxから返金操作を呼びます。別途「上長承認」の状態を追加した例ではありません。決済は別SQLiteを持つ模擬サービスで、実際の課金・返金や外部通信は行いません。SDK・公開API・依存は追加していません。

## 構成

- [refund-domain.ts](../scripts/fixtures/booking-alpha11-study/refund-domain.ts)：キャンセルイベントから予約ID・所有者を取り出す純粋な業務関数。Reactや決済adapterを必要としません。
- [refund.tsx](../scripts/fixtures/booking-alpha11-study/refund.tsx)：PaymentGatewayをContextへ供給し、カスタムHookとrefundRequested.Componentで操作を登録します。BookingServiceと同じrootへ合成します。
- [ports.ts](../scripts/fixtures/booking-alpha11-study/ports.ts)：bookingEventsの宣言オブジェクトを、保存側と返金接続側で共有します。既存のイベント名は変更していません。
- [mock-payments.ts](../scripts/fixtures/booking-alpha11-study/mock-payments.ts)：別DBで支払・返金を永続化する決済シミュレーター。返金額は事前登録した支払額の全額で、HTTP入力からは指定しません。

接続はrefundOnCancellationにevent・operation・inputとしてまとめ、配送時にはその操作宣言をroot.executeへ渡します。同じ操作名やイベント名を文字列で再入力しません。普通の型付きオブジェクトと関数による一経路の接続であり、汎用のdispatcherや新しい独自ランナーではありません。

イベント型名だけで返金を許可せず、業務値もcancelledであることを純粋関数で確認します。型検査では予約ID・操作者IDの取り違えと、通知を操作入力へ直接渡す誤りを拒否します。

## 保存と回復

1. 既存Workflowが権限・状態・期限・versionを検査します。
2. 既存Repositoryが予約・receipt・outboxを同時commitします。業務失敗や保存失敗では配送しません。
3. outboxのbookingEvents.cancelledだけをrefundRequestedへ接続します。作成・変更通知では返金しません。
4. 返金成功後、従来の通知先を呼び、最後にoutboxをackします。返金失敗ならそのイベントはpendingに残り、キャンセルの成功結果にdeliveryFailuresを添えます。
5. 元のキャンセル要求を同じrequestId・内容で再送すれば、receiptからキャンセル結果を返し、保留outboxを再配送します。予約を再保存しません。

返金キーは操作宣言の安定名とoutboxの安定IDから作ります。模擬決済は同じキー・内容には保存済み返金を返し、内容が違えばRefundConflictです。一予約一回の全額返金という業務契約なので、別キーによる二度目の返金も拒否します。

返金DBがcommitした後に応答が失われても、booking側にはpendingが残ります。両DBを閉じて再接続し、同じキーで問い合わせると既存返金を回収できます。ackや後続通知だけが失敗した場合も同じキーを再利用します。返金操作名やイベントIDの形式を変更するとキーが変わるため、既存outboxと決済側キーの移行が必要です。

## 残る手書きの接続

PaymentGatewayのContext・Hook、操作登録、キャンセルから返金入力への変換、成功後の通知順序は業務側に明示しています。返金の順序や配送先を任意の関数から推測させていません。既存BookingService、保存、再送、outbox配送ループは複製していません。今回一経路を接続できたという証拠から、汎用のイベント接続APIが不要だとは断定しません。

refundRequestedは内部用の操作です。rootの操作一覧やexecuteByNameをそのままHTTPへ公開してはいけません。既存HTTPの許可リストは予約の三操作だけです。業務ルールを通過して永続化したoutboxを信頼できる入力境界とし、外部から任意のキャンセル通知を受け付けるAPIは追加していません。

## 試す

```sh
node scripts/test-booking-alpha11-study.mjs
# 表示されたconsumerディレクトリへ移動
npm run demo:refund
```

デモは新しい検証用DBを作り、支払済みデータを模擬決済へ登録します。決済停止中のキャンセル成功・pending=1・refunds=0を示し、同じ要求の再送でreplayed・pending=0・refunds=1へ回復します。Node 26以降を使ってください。

## 検証と限界

[refund.test.tsx](../scripts/fixtures/booking-alpha11-study/refund.test.tsx)の8件を既存21件へ追加しています。TS6/7、宣言生成、生成宣言consumer、開発/本番で各29件とデモを実行します。

- 作成・変更では返金せず、保存済みキャンセルだけが全額返金を一度要求する。
- 業務拒否・保存失敗・receipt書込み失敗で返金しない。
- 返金失敗でもキャンセルの成功を保持し、再送でpendingを回復する。
- 返金commit後の応答喪失を注入し、両DB再接続後に二重返金せず回復する。
- 返金commit後に子プロセスをSIGKILLし、別プロセスで予約receipt・決済DB・pendingを回復しても新しい保存・返金が発生しない。
- ack・後続通知失敗、重複した同時配送でも返金効果は一件に保つ。
- 同じキーでの入力変更、同じ支払への別キー返金を拒否する。
- 純粋なイベント変換と型付き宣言の接続を確認する。

これは本番の決済事業者の保証ではありません。実システムでは、事業者の冪等キーの保持期間・照会API・同時要求時の契約を確認する必要があります。部分返金、通貨・税計算、決済認証、定期relay、lease、dead-letter、恒久エラーの運用、払い戻し監査は今回の対象外です。自動スケジュールや無条件の書込みリトライは追加していません。キャンセルと外部決済の二つのDBを一つのトランザクションにしたり、配送exactly-onceを保証したりはしません。

ローカル証拠はartifacts/booking-refund/と、各consumerのevidenceです。これは保守者による実装・評価であり、別AIや人間による新しい初回試用ではありません。過去のalpha.12試用の凍結ソースは変更していません。
