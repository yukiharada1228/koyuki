# 本物のReactで動く予約取消サービス

未公開の開発版を使う、新しいQuick Startです。ReactのHooks・Context・JSXと
Koyukiの業務実行を組み合わせ、SQLiteで保存・再送・outboxを検証します。
Node.js 26以上が必要です。Reactを二重ロードするsymlinkではなく、tarballをインストールします。

リポジトリのルートで：

```sh
npm ci
npm run prepare:react:bookings -- ../my-react-bookings
cd ../my-react-bookings
npm install
npm run check
npm test
npm start
```

既存ディレクトリは上書きしません。この開発版は未公開です。
`npm run test:react:bookings`は同じ手順を一時ディレクトリで再現します。

- `model.ts`：業務の状態型と、外部入力・保存データを検証する入口。
- `domain.ts`：React・SQLiteに依存しない業務ルールと状態遷移。
- `app.tsx`：本物のReactのProvider、useContext、useMemo、useState、useEffect。
- `repository.ts`：状態・receipt・outboxの同時commit、CAS、永続再送。
- `http.ts`：注入した認証adapter、unknown入力の検証、要求ごとの独立root。
- `bookings.test.tsx`：保存前失敗、commit後の応答喪失、再起動、通知障害、並行要求、実TCP。

`defineServerOperation`の識別子をJSXの登録と型付きdispatchで共有します。
別の識別子が同じ名前を持っていても、その識別子でのdispatchは拒否します。
`renderAsync`はcommitを待ちます。Effectの完了や業務処理の完了待ちとは別です。
`unmountAsync`もcommitを待つため、passive Effectのcleanupはその後になる場合があります。
Reactのstateは観測用です。DBのversion、receipt、認証済みActorが業務の正しさを決めます。

通知はシステム共通の配送先へoutboxから行います。少なくとも一回の配送であり、
並行配送やクラッシュ時の重複を受信側でevent.idにより排除してください。
サンプルには配送workerのleaseや完全なメール送信基盤はありません。
通知失敗でcommit済みの取消を失敗へ変更せず、pendingとして残します。

HTTPの認証は利用者が実装して注入します。テストの固定tokenはテスト専用です。
HTTP serverのclose後にrepositoryを閉じます。サービス停止が新規受付と実行中要求の終了を所有します。
Reactのアンマウントだけで実行中のDB処理が取り消されることはありません。

## 依存の方向

- `model.ts`：Valibotによる入力検証と`BookingId`・`ActorId`の型。Valibotはこのサンプルの依存で、Koyuki本体へ追加する依存ではありません。
- `domain.ts`：`koyuki/core`のResultとWorkflowによる業務ルール。
- `ports.ts`：Applicationが必要とする保存・再送・購読・通知配送の契約。
- `cancellation.ts`：React・SQLiteを参照しない取消ユースケース。`createCancellation(port, actor).run(input)`で直接実行可能。
- `repository.ts`：契約を実装するSQLite adapter。CAS、receipt、outboxの原子保存を所有。
- `app.tsx`：Reactで依存を渡し、操作と一時的なstateを登録。

`useMemo`は構築コストを抑えるために使います。ユースケースの構築は何度実行されても安全で、初期化時に保存や通知を行いません。HTTP adapterは要求ごとにrootを作るため、`pending`・`completed`・`changes`は要求のroot内だけの値です。サービス全体の集計には別の共有ストアを使います。rootのcommit完了はpassive Effectの購読完了を保証しません。

## IDと外部入力

`parseActorId`は認証adapterが返した値を、`parseCancelInput`はunknownの要求を検証します。成功したResultから得られる値を渡すので、利用側で`as ActorId`などを書く必要はありません。具体例は`main.tsx`と`http.ts`にあります。

`BookingId`と`ActorId`は異なる型です。予約IDを`BookingService`のactorへ渡すことや、操作者IDを取消のidやRepositoryのreadへ渡すことを型検査で拒否します。ブランドは形式検証と型の区別を表し、本人確認や予約へのアクセス権を証明するものではありません。認証はadapter、所有者の認可は純粋な業務関数の責務です。

業務IDの空文字・前後空白は拒否し、暗黙にtrimしません。再送の`requestId`は空白だけの値を拒否し、受け付けた文字列は変更しません。永続化済みの正常なIDやreceiptキーを新しい名前へ置換する変更ではありません。状態名とエラー名はUnionのままです。

DBの行・receipt・outboxやHTTPの一覧応答も検証します。不正な保存データを正常な状態へ読み替えず、破損として扱います。配送対象の破損では外部通知せずpendingに残します。versionの上限では`VersionExhausted`を返して保存を止めます。既存DBの移行や書き換えは自動実行しません。

以前のサンプルからは、型と入力parserのimport先を`domain.ts`から`model.ts`へ移し、propsや`startBookingService`へ渡す生の文字列をparserで検証してください。これは未公開サンプルの破壊的変更です。フレームワーク独自のID生成APIは追加していません。

## アプリケーションのrootへ組み込む

`BookingService`は`repository`・認証済みの`actor`・`notify`をpropsで受け取ります。これらを内部のContextから操作へ供給するため、呼び出し側は内部Providerを並べる必要がありません。通知を送らないデモでも、何もしない関数を明示して渡します。暗黙の通知先はありません。

`demo-server.tsx`は、アプリケーションが所有する一つのrootに`BookingService`と`ReservationService`を並べます。予約作成の部品も`store`・`actor`をpropsで受け取り、取消サービスのContextに依存しません。`bookings.test.tsx`では二つの部品へ異なる操作者を与え、一覧と取消の操作者・通知先が分離されることを検査します。

rootを作成する補助関数`startBookingService`も同じ部品を使います。初回renderの失敗ではrootをアンマウントして再throwします。これはpassive Effectの完了待ちや開始済みI/Oの中断を保証するものではありません。

以前のサンプルから移行する場合、引数なしの`<BookingService />`を三つのprops付きへ変更します。`app.tsx`の`Repository`/`Actor`、`demo-service.tsx`の`ReservationStore`のContext値は外部からimportしません。`ReservationStore`のポート型は残っています。これは未公開サンプルの構成変更で、Koyukiパッケージの公開API変更ではありません。

`.effect('booking.decide', decision, ...)`は純粋な判断に名前と入力の引き継ぎを付けています。`.effect()`をI/O専用と解釈しないでください。

## ブラウザで触れる予約アプリ

準備した独立プロジェクトで次を実行します。

```sh
npm run demo
```

http://127.0.0.1:4178 を開きます。予約の作成・一覧・検索・キャンセル、実行ログ、同じキャンセル要求の再送を試せます。画面はReact DOM、業務サービスはKoyukiのReact rendererで動きます。入力検証はWorkflow、保存はProcess、キャンセルは既存のActionとwithReplayを利用しています。

デモではAliceを固定の操作者とし、外部の通知は送信しません。データは独立プロジェクトの`.data/demo.sqlite`へ保存されます。`PORT`と`BOOKINGS_DB`で変更できます。同じスペース・日付・時刻の予約をSQLiteの単一INSERTで拒否します。キャンセル後は同じ時間を再予約できます。予約ID内のJSON配列にデモ用の表示情報を格納しており、実運用では専用の予約モデルとDB列へ分けてください。

`demo-service.tsx`がサーバーの操作、`demo-server.tsx`がHTTPとSQLiteの組み立て、`demo-client.tsx`が画面です。`demo.test.ts`で重複予約の並行要求、入力拒否、取消の再送、再起動後の保存を検証しています。
