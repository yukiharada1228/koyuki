# 予約サービス

ReactのProviderとHooksで、SQLiteへ保存する予約取消サービスを構成します。

## 手元で実行する

```sh
npm run prepare:react:bookings -- ../my-react-bookings
cd ../my-react-bookings
npm install
npm run check
npm test
npm start
```

## 業務とReactの分担

model.tsに業務の状態型と入力検証、domain.tsに純粋な業務ルールと状態遷移、app.tsxに実Reactの構成、repository.tsにCAS・receipt・outboxを置きます。HTTPでは認証adapterを注入し、unknown入力を検証してから要求ごとのrootへ渡します。

`BookingService`はrepository・認証済みactor・notifyをpropsで受け取ります。自分で所有するrootへ他の業務部品と並べられ、内部Contextをimportする必要はありません。通知しない場合も、何もしない関数を明示します。

[Reactのサービス構成のソース](/sources/bookings-app.tsx)と[SQLite adapter](/sources/bookings-repository.ts)を読めます。

## IDを取り違えない

[業務モデルと入力検証](/sources/bookings-model.ts)では`BookingId`と`ActorId`を区別します。`parseActorId`・`parseCancelInput`の成功値を使うことで、無検証の型アサーションを要求しません。操作者IDを予約IDとして渡す誤りを型検査で拒否します。検証にはサンプル側のValibotを使い、Koyuki独自のID APIを増やしません。

この型は本人確認を保証しません。認証adapterと所有者の認可は別に必要です。状態・エラーはUnionで表し、安定した操作名・receiptキーは保持します。正常な永続データの名前は変えず、不正な保存データは破損として拒否します。

## 検証すること

無権限の拒否、保存前失敗のrollback、commit後の応答喪失、永続再送、再起動、通知失敗、並行要求、HTTPの終了とrootの終了を検証します。Reactの更新とDBのcommitを同じものとして扱いません。
