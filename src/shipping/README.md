# 配送業務のauthoring例

業務ルールは`domain.ts`の独立した関数とWorkflow。`application.tsx`は
注文取得・サービス選択・見積取得のResource依存と保存・再送を組み立てる。

```tsx
import { h, createApplication } from 'koyuki/experimental';
// 以下はアプリ自身の業務部品。Koyukiのパッケージexportではない。
import { Shipping, Shipper, Shipments, shipment } from './application.js';

const app = createApplication(
  <Shipping.Provider value={repository}>
    <Shipper.Provider value={{ id: 'dispatcher', canShip: true }}>
      <Shipments />
    </Shipper.Provider>
  </Shipping.Provider>,
);
await app.execute(shipment, {
  requestId: 'dispatch-order-1',
  input: { orderId: 'order-1', country: 'JP', weightGrams: 1000 },
});
```

Guardはreceipt確認より先に実行する。取得の順序は業務宣言が指定し、
フレームワークが推測するものではない。Repositoryの認可・外部入力の
検証はホストも担当する。canShipは認証済みのホストが供給する情報であり、
利用者のHTTP入力をそのまま渡す例ではない。

`memory.ts`は比較用。同期区間で注文更新・receipt・outboxをまとめて
変更するが、再起動を越える永続性や複数プロセス間の排他はない。
本番では同じRepository契約をDBのトランザクションとCASで実装する。
receiptは安定した操作名・操作者・requestIdで分離し、入力の相違を拒否する。
イベントは保存に成功してから配送し、再送では再公開しない。

`npm run demo:shipping`は通常のApplicationをEffectで実行する。
`createShippingApp(repository, actor)`に実行器の指定は不要。第3引数は
任意のScope取得/解放設定であり、実行器選択ではない。

`createShippingAction`は同じEffect基盤へ合成する低レベルfacadeとして残る。
移行前の実行器はartifactsの比較用コピーに隔離した。
変更点・制約・測定結果は[単一基盤の評価](../../docs/effect-unification.md)を参照。
