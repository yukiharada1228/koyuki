# collectEffects

`koyuki`からimportします。collectEffectsは並行数を制限して明細の非同期処理を実行します。保存の原子性や安全な再試行の条件を自動で推測しません。

perform(item, index)と正の整数concurrencyを渡し、返された関数を入力配列で実行します。全件成功時の値は入力順です。業務エラーは失敗したindexとerrorの配列として集約し、Workflowのように最初のerrで全件を止めるAPIではありません。

想定外の例外では新しい作業の開始を止め、開始済みの処理の完了を待ってからrejectします。完了済みI/Oのrollbackや暗黙の再試行は行いません。不正なconcurrencyは構成時のRangeErrorです。

## 使用例

入力順の通知結果を集約する例です。通知先の冪等性や配送の永続化は別の契約で、送信済みの通知を取り消す機能はありません。

<!-- example:collection-effects-reference -->

同期の明細検証には[collectEachとfoldEach](/reference/validation)を使います。非同期処理のエラー集約と、保存済みの業務結果を同じものとして扱わないでください。

## 正確な宣言

<!-- api:signatures -->
