# React expense lesson

申請・上長承認・取り下げを、同じReactコンポーネントとカスタムHookで組み立てる教材です。

- `domain.ts`: Valibotによる外部入力とIDの検証、状態、純粋なWorkflow。React/DBをimportしません。
- `application.tsx`: Context、カスタムHook、props、型付き操作の登録。既存のbindMutation/defineAction/withReplayを使用します。
- `ports.ts`: React/DBに依存しないRepository契約、receiptのfingerprint、保存・読込で共有する安定した通知ID。
- `repository.ts`: CAS・receipt・outboxの意味を試すメモリadapter。
- `policy.tsx`: 同じExpenseServiceへapprovalLimitをpropsで渡し、3,000円の経費を承認する例。ホームで上限を変えて実行します。
- `lesson.ts`: 公開importだけで申請・承認・取り下げ・再送を実行するシナリオ。ホームのデモも使用します。
- `verify.ts`: 同じシナリオの結果から状態・履歴・再送・認可・保存回数を検証。入力作成のactor/requestと結果取得のvalueは、定義元の`lesson.ts`から直接importします。検証ファイルを通常の補助関数の入口にはしません。
- `inspect.ts`: 同じ承認Workflowからtraceと選択値captureを得る、DB/Reactに依存しない観測関数。
- `inspection-example.ts`: 検証済みの教材データを作り、上長と本人で同じ観測関数を呼ぶ実例。ReactやRepositoryは使いません。
- `verify-inspection.ts`: 観測関数の成功・失敗停止・入力不変性を検証するコード。
- `composition.tsx`: ExpenseServiceのpropsを引き継ぎ、独立した操作とJSXで組み合わせる部品。
- `verify-composition.tsx`: アプリ所有のrootで合成し、描画時のI/O禁止と一回保存を検証。

リポジトリのルートで実行します。

```sh
npm run build
npx tsc -p examples/react-server-expenses
npx tsx --test tests/expense-authoring.test.ts
npm run test:docs:examples
```

最後のコマンドはtarballを別プロジェクトへインストールし、TypeScript 6/7、宣言生成と生成宣言からの利用、入力/IDの拒否、development/production実行を検査します。Valibotは教材アプリの依存であり、Koyuki本体の実行時依存へ追加していません。

Actorは認証adapterが確認した値を渡します。parseActorは形とIDを検証するもので、ログイン・本人性を確認する機能ではありません。rootは一つの操作者に限定し、並行要求のたびに共有Providerを書き換えません。

他の業務部品と組み合わせる場合は`ExpenseService`へRepository・Actor・notify・任意のapprovalLimitをpropsで渡します。非公開Contextを外から組み立てる必要はありません。`startExpenseService`も同じ部品を使う開始用ヘルパーです。同じ操作名を登録する部品を同一rootへ二つ置くことはできず、Reactのkeyでは名前空間を分けられません。

メモリadapterは一つのJSプロセス内で同期的に状態・receipt・outboxを更新します。永続性、実DB transaction、プロセス障害からの復旧を保証しません。通知は要求ごとに配送し、失敗した分は再送時に残して再配送します。at-least-onceなので受信側にもevent.idによる重複排除が必要です。バックグラウンドworker・再配送スケジュール・多段承認・監査保存は、この教材には実装していません。

## ローカルD1

`d1/repository.ts`は同じRepository契約を実装します。receipt INSERTのSQL triggerでCAS・状態・outboxを原子的に保存します。`d1/schema.sql`は新規教材DB用で、既存DBへの移行手順ではありません。D1の型はWranglerの生成型から検証します。

`npm run test:workers`は独立consumerへこのソースをコピーし、ローカルD1のSQL失敗によるrollback、別々のHTTP要求の競合、通知/ack失敗、実際のworkerd再起動後のreceipt回復を検証します。実DB接続をメモリの試験結果で代用していません。

コミット応答の喪失はRepository境界で模擬し、受信側は同じローカルD1内の別表で模擬します。外部ネットワーク、Cloudflareエッジ本番、配送workerの運用の保証へは拡張しません。NodeのSQLite/HTTP例は別の`react-server-bookings`にもあります。
