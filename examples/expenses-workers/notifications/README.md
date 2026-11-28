# 永続的に重複排除する通知受信Worker

経費Workerの`NOTIFICATIONS`サービスbindingだけから呼ぶ想定。公開HTTP endpoint用の認証は提供しない。`workers_dev: false`、公開routeなし。独立したD1 `INBOX` bindingを使う。

`POST /events`のIdempotency-Keyとイベントidを一致させる。入力を検証してschema順に正規化し、同じidの内容を比較する。初回は201、同じ内容の再送は200、同じidで異なる内容は409。JSONのキーの順序は意味に含めない。16KiB超の入力は拒否する。

`inbox`へのINSERTとAFTER INSERT triggerの`notifications`レコード追加が同じ原子的処理。並行受信の敗者は一意制約により更新せず、既存receiptを照合する。再起動してもD1に残った記録で判定する。

**受信側の業務更新とはD1への通知レコード追加だけ**。メール送信、外部API、決済等との原子性は保証しない。送信側の配送契約はat least onceであり、通信自体のexactly onceを実現したものではない。

[経費APIの手順](../README.md)、[検証記録](../../../docs/expenses-workers-validation.md)を参照。ローカルの二Worker/D1検証では、並行初回受信、応答消失、再起動、キーの内容不一致を試す。実メールや外部通知は送らない。
