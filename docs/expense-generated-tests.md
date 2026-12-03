# 経費・タグの生成試験

Issue #8。既存の公開`sampleModel`/`sampleModelAsync`を使い、実装とは独立した仕様からイベント列を生成します。新しいgeneratorや縮小エンジンは追加しません。

## 経費

`tests/expense-model-sequences.test.ts`は`koyuki/testing`の公開importを使用します。#7の独立したreferenceを共有し、実装の返り値を期待値へ採用しません。

- 金額0・1・3000・3001・100000・100001、領収書有無を初期値にする。
- seed 0・42・4294967295ごとに、六case・二十操作の列を生成。計4320辺を比較し、同じseedで結果を再現する。
- draft/manager/finance/approved/rejectedと、InvalidState/Forbidden/SelfApproval/InvalidAmount/ReceiptRequired/ReasonRequiredを実際に通ったことも検査する。
- 自己承認バグではseed 42の反例を再現し、余分な失敗操作を削除して申請→自己承認の二操作へ縮小。初期金額も100001から、指定した候補の3001へ縮小する。

sampledは生成範囲で反例がなかったという結果であり、全探索のpassedではありません。one-deletion-minimalも、候補・試行上限の下で一操作の削除では再現できないという意味です。あらゆる入力値・操作列に対する大域的最小を保証しません。経費のこの試験は純粋なルールの比較であり、経費のSQLite Repositoryを新しく実装したものではありません。

## メモリとSQLiteの共通契約

`tests/tag-model-sequences.test.ts`は同じ独立モデルから生成した期待辺を、既存のメモリ/SQLiteタグadapterへ適用します。重複ラベル・上限・古いversion・名称境界を確認し、adapterごとに期待値を緩めません。

`tests/tag-replay-model.test.ts`は`sampleModelAsync`で、同じ保存判断の再送、変更された判断、古いsnapshotを生成します。beforeごとにadapter状態を構築して試行を分離し、縮小が前回のDB副作用に依存しないようにします。fixtureのopen/closeも試験します。SQLite比較があることから他のDBにも同じ保証があるとは推定しません。

## 雛形と仕様の役割

利用者が指定するのはinitial、許容するevents/入力境界、独立したstep/invariant、実装を比較するcheckです。adapterを使うcheckではfixtureの作成・分離・終了も利用者が定めます。文書や既存試験を雛形として、この仕様部分を自分の業務に置き換えます。

フレームワークが生成するのはseedに基づくイベント列と、失敗時の元の列・縮小したwitnessです。任意のTypeScriptから正しい業務仕様や期待値を抽出したり、完成した`.test.ts`ファイルを自動出力したりするものではありません。型で接続できても業務仕様が正しいとは限らず、referenceのレビューは必要です。

## 再現

```sh
npx tsx --test tests/expense-model-sequences.test.ts tests/tag-model-sequences.test.ts tests/tag-replay-model.test.ts tests/model-sequences.test.ts
```

これらはローカル試験と一時DBです。React rootや実認証、本番DBの構築を要求しません。期待仕様のレビュー・seed・縮小候補・試行上限を記録し、仕様の変更時にモデルと実装を別々に確認します。
