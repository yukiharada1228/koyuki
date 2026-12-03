# auditRecord

`koyuki`からimportします。監査のメタデータを作る純粋な関数であり、保存やログ送信は行いません。

## 引数と戻り値

### auditRecord(identity, operation, change)

認証済み操作者・操作ID・定義の版・時刻と、対象ID・更新前後のversionから監査メタデータを作ります。時刻は呼び出し元が渡し、業務payloadやtokenを自動で含めません。返すrecordはfreezeされますが、保存は行いません。時刻・文字列・versionが不正ならTypeErrorを投げます。監査を業務更新と原子的に保存する契約はRepositoryへ置きます。


`identity`は認証境界から得たactorId、要求のoperationId、definitionVersion、occurredAtを持ちます。`operation`は業務操作の安定名です。`change`にはtargetType・targetId・beforeVersion・afterVersionを渡します。返すrecordはschema: koyuki.audit.v1を持ちます。操作宣言がある場合はそのnameを使い、別の文字列を再入力する必要はありません。

## 操作宣言を参照して記録を作る

次は、既存の操作宣言から安定名を読む、普通のTypeScript関数です。`operation`は`submission`や`approval`のような宣言オブジェクトを渡せます。新しい操作を登録したり、同じ名前を再入力したりする必要はありません。読み取るのは`name`だけなので、React rootを構築せずに呼べます。

<!-- example:audit-reference -->

`expenseAudit(identity, approval, change)`は`AuditRecord`を返します。`identity`は認証境界で確認した操作者と要求情報、`change`は保存対象のID・更新前後のversionです。時計やログイン状態を内部で読み取りません。ここでは対象種別を`Expense`へ固定し、説明文やtokenを監査へ含めません。

この関数が返す時点では、業務更新も監査保存も行っていません。両方を必ず残す必要があるなら、Repositoryの同じtransaction内で保存してください。`actorId`や`targetId`の文字列形式を検査しても、本人性・権限・DBとの一致を保証するものではありません。業務側で定義した型付きIDと認証結果からメタデータを構成します。

掲載元と同じ関数を公開配布物で検査し、生成宣言からも操作参照とversionの型を確認します。余分な入力フィールドを記録せず、入力を変更しないことも確認します。

## 保存・保持と改ざん耐性

保存adapterは状態更新と監査INSERTを同じtransactionに置き、再送では既存receiptを確認して成功監査を増やさないようにします。記録する操作者は認証境界から要求単位で渡し、入力payloadのactorIdや共有の「最後の操作者」を採用しません。

テスト用SQLite監査adapterは自動削除を行いません。保存期間・個人情報の削除・バックアップ保持・参照権限は運用側で決めます。監査とreceiptの保持方針は別です。一意制約と原子的保存は整合性の対策であり、管理者によるUPDATE/DELETEやファイル置換を防ぐ署名・WORM保存ではありません。拒否された操作の記録も、成功変更の監査とは別の契約です。

## 不正なメタデータ

文字列は1〜200文字で前後空白を許可しません。時刻はtoISOStringと一致するUTCのISO文字列です。afterVersionは1以上の安全な整数で、beforeVersionがnullなら作成、整数ならafterVersionはその値のちょうど次である必要があります。これはメタデータの形の検証であり、操作者の権限やDB上の実versionを照会するものではありません。

業務payload・エラー・token・周囲の時計を自動で読み取りません。監査を業務更新と同時に残す必要がある場合は、[Transaction境界](/reference/contracts/transactions)とRepositoryの原子的保存を構成します。

## 正確な宣言

<!-- api:signatures -->
