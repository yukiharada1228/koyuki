# モデルによる試験

`koyuki/testing`からimportします。有限の参照モデルを定義して探索し、大きい探索ではイベント列のサンプリングと反例の縮小を使います。業務関数から仕様を自動抽出するものではありません。

## exploreModel(definition)

有限の参照モデルを幅優先で探索します。業務関数からテスト仕様を自動抽出する機能ではありません。利用側がinitial、stateを区別するkey、次のevents、期待する遷移を返すstep、実装と比較するcheckを定義します。任意でinvariantを加え、depth・states・transitionsの上限も指定します。

同じkeyの状態は同じ将来の挙動と実装検査を意味する必要があります。keyの設計が粗いと、本来違う状態を探索から落とします。状態・イベント・出力はsnapshotで複製できるデータにし、callbackは独立したコピーを受け取ります。

結果のkindを確認してください。

- passed：指定した有限モデルの探索を終えました。
- limited：上限へ達しました。成功と同じ扱いにしません。
- counterexample：不変条件か実装比較に失敗し、initialとイベント列のwitnessを返します。
- defect：モデルのcallbackやsnapshotに問題があります。phaseとcauseを確認します。

不正な上限はRangeErrorです。モデル内のcallbackの例外はdefectとして報告します。passedも、利用側が定義しなかった状態・イベント・実DBの整合性を証明するものではありません。

## sampleModel・sampleModelAsync

全探索が大きい場合は、seedとcases・length・shrinkAttemptsの上限でイベント列をサンプリングします。乱数はeventsへ渡す関数を使い、同じ入力と純粋なcallbackで再現できるようにします。sampleModelAsyncではcheckがPromiseを返せます。

結果のsampledは試した範囲で反例がないという意味です。反例では元の列と縮小したwitnessを返しますが、上限や指定した候補に制約され、全体で最小の反例とは限りません。acceptsは縮小した列を参照モデルで実行できるかを判断するもので、実際の操作者への認可ではありません。

非同期checkでRepositoryなどを使う場合は、渡されたbefore状態ごとに実装側の状態を再構築・分離してください。縮小では途中の列を繰り返し試すため、前の試行のDB状態を使い回すと比較自体が不正になります。


## 有限モデルを定義する例

<!-- example:model-reference -->

`exploreSubmission()`で手書きの参照モデルと業務関数を比較します。この例は一つの正常な申請経路だけです。権限・状態の組合せは[経費教材](/learn/expense-workflow)、実DBの競合・再送は[保存教材](/learn/persistence)で別に検証します。React部品の更新はReactのact、配布サービスは実際のスケジューラーでも検査します。

## 正確な宣言

<!-- api:signatures -->

## 業務例への適用範囲

リポジトリの`tests/expense-finite-model.test.ts`は、申請・段階承認・却下の独立モデルを有限探索します。`tests/expense-model-sequences.test.ts`は同じ仕様を使い、金額境界・操作者・操作列をseed付きで生成し、反例の操作列と初期金額を縮小します。学習用の一経路だけの例と、これらの開発用受け入れ試験を区別しています。

メモリとSQLiteの共通adapter比較は`tests/tag-model-sequences.test.ts`と`tests/tag-replay-model.test.ts`です。生成されるのはイベント列・witnessであり、業務仕様や完成したテストファイルではありません。利用者が独立した期待仕様と、試行ごとのDB状態の分離を定義します。
