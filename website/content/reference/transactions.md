# Transaction境界

`koyuki`からimportします。同期driverと非同期hostでは接続方法が異なります。DBのCAS・状態とreceiptの原子的保存はadapterで実装します。

## 同期と非同期を選ぶ

同期のSQLite接続には`createSyncTransaction`、Promiseを返すORMなどには`inTransaction`を使います。ReactのcommitやEffectのScopeをDB transactionへ自動変換するAPIではありません。

### createSyncTransaction(driver, observe?)

同期のbegin・commit・rollbackを持つdriverを渡し、返された境界のrun(work, context?)へ同期Resultを返すworkを渡します。一つの接続につき一つの境界を使い、入れ子や実行中の再入を拒否します。async関数や分散I/Oをこの境界へ渡しません。

workのokでcommit、errでrollbackして同じResultを返します。workの例外はrollback後にTransactionFailureとして投げ、元の例外をcauseへ保持します。begin失敗はnot-startedですが、commit失敗はrollbackが呼べたとしてもoutcome: unknownです。commitやrollbackの失敗後は境界を再利用せず、接続とreceiptから結果を確認します。診断用observeの失敗はtransaction結果へ反映しません。

### inTransaction(host, work)

非同期driverではhost.transactionが接続contextをworkへ渡し、commit/rollbackを所有します。workのerrは内部の要求別マーカーでtransactionを中断し、hostがrollback後に同じ例外をrejectしたことを確認してから、元のerrを返します。

hostが例外を握りつぶす、callbackを複数回呼ぶ、結果を取り替えるなどの違反はTransactionHostFailureです。driver自身の例外もrejectし、DBの結果を推測して業務エラーに変換しません。ORMなどのtransaction APIへ接続する場合、このcallback契約をadapterで試験してください。


## 保存処理を接続する

次は、既に業務ルールで決めた予算更新を保存する、通常のTypeScript関数です。対象の選択・認証・金額の妥当性はこの関数の責務ではありません。`expectedVersion`を使ったCASと、状態・receiptの同時保存は`save`を実装するadapterが担います。

<!-- example:transaction-reference -->

同期接続では`const write = createBudgetWriter(driver, save)`を接続の作成時に一回構成し、`write(update)`を呼びます。呼出しごとに新しい境界を作ると、同じ接続の再入検査や使用不可状態を共有できません。`save`が`err`を返すとrollbackし、その業務エラーを返します。`Promise`を返すsaveは型検査で拒否します。driverの各メソッドも同期の`undefined`を返す契約です。driverオブジェクトは`satisfies SyncTransactionDriver`で確認し、DBライブラリの戻り値やPromiseをそのまま返さないようにします。

非同期接続では`createAsyncBudgetWriter(host)`が返した関数を`await write(update)`で呼びます。`host.transaction`が渡す接続だけで保存し、callbackの成功後にcommit、例外をrollbackした後に同じ例外をrejectするhostへ接続します。エラーを握りつぶしたり、新しい接続で一部だけ保存したりするadapterは、この契約を満たしません。

掲載例はdriverやORM自体を実装していません。検証用のメモリfixtureでcommit/rollbackの呼出しと失敗伝播を確かめますが、それを実DBの原子性・永続性の証明にはしません。D1の`batch`のようにcallback型transactionと異なるAPIは、無理に`TransactionHost`へ見せかけず、[Repository側の原子的保存](/learn/persistence)で扱います。

## 結果不明と再送

commitの応答が失われた場合は、例外だけから未保存と判断しません。同じ安定した要求IDのreceiptを新しい接続から照会し、[withReplay](/reference/contracts/withReplay)などの明示した境界で回復します。無条件に業務書込みをやり直しません。

## 正確な宣言

<!-- api:signatures -->
