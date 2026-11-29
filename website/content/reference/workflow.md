# workflow / Result

## ok・err

ok(value)は成功値、err(error)は想定した業務失敗を作ります。Resultはokというタグで判別するUnionです。想定外の例外を自動的に業務エラーへ変換しません。

## workflow(name, rule)

nameはtraceの表示名、ruleは入力からResultを返す同期関数です。戻り値はWorkflowで、入力・成功・失敗型を推論します。

## then(name, rule)

前段の成功値を次の関数へ渡します。失敗した時点で後続を止めます。隣接する入出力が合わなければ型検査で拒否します。

## run(input)とinspect(input)

runはResultを返し、Applicationなしで単独実行できます。inspectは同期の純粋計算とtraceを取得します。操作の取得・保存まで行うApplication.executeDetailedとは異なります。

## 注意点

純粋性を自動証明しません。ルール内へDBやHTTPを混ぜず、Resource・Repository境界へ分けてください。

## branchと検証の集約

`branch(name, predicate, yes, no)`は成功値に応じてどちらかのWorkflowを選び、選ばれた経路だけを実行・観測します。type predicateによる絞り込みにも対応します。

`combine(results)`は評価済みResult列を位置でまとめ、最初の失敗を返します。すでに評価済みの計算を止めるものではありません。`collect(fields)`は独立した検証の全失敗をfield付きで集めます。`collectEach(rule)`は配列要素の全失敗をindex付きで集める同期Ruleです。`foldEach(initial, reduce)`は依存する配列計算を順番に畳み、最初の失敗で止まります。非同期処理の並列実行とは分けてください。

`fromThrowable(perform, failure)`と`fromPromise(perform, failure)`は、明示したI/O境界で例外を業務エラーへ写す関数を返します。前者はPromiseをawaitしません。変換関数自体がthrowすれば例外です。

## 正確な宣言

以下は生成宣言の参照用抜粋です。単体の実行例ではありません。完成例はQuick Startと経費教材を参照してください。失敗・中断・保存の保証は[実行契約](/reference/contracts)へ。

<!-- api:signatures -->
