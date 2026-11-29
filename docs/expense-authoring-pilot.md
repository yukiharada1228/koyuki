# 経費承認のauthoring試作

2026-11-29。React・LangChain.jsの[調査](research/react-langchain/README.md)を受け、既存の公開APIだけで経費・休暇の組み立てを簡潔にした。未公開のworking treeの変更であり、npm alpha.8へ反映済みという意味ではない。評価はAIによる実装・比較で、人間の初見評価はまだない。

## 実装した形

経費の取得・保存・再送を、一つの通常のカスタムHookへまとめた。安定した操作名は維持し、業務の関数は変更しない。

```tsx
export const approval = defineOperation('expense-budget.approve.v1', () => ({
  ...useExpenseOperation('approve'),
  execute: budgetedApproval,
}));
```

`useExpenseOperation`はContextからRepositoryと操作者を取得し、操作者をコピーして固定する。返すものは`load`・`save`・`replay`・`emits`の通常のオブジェクトである。新しいOperationGroupやWriter、実行ループは追加していない。取得結果を一度だけ使う箇所にはResourceを要求しない。

実装は[application.tsx](../src/experiments/expense-budget/application.tsx)、独立した業務関数は[domain.ts](../src/experiments/expense-budget/domain.ts)を参照。利用プロジェクトでは公開入口`koyuki`からimportする。配布物試験はサンプルの内部importを公開importへ置き換え、内部パスが残る場合は失敗する。

構成は引き続きJSXで表す。試験では同一の構成ツリーを`createApplicationTemplate`へ渡し、要求ごとの`template.scope(provide)`でRepositoryとActorのProviderを供給する。scopeは新しいハンドラーを構築する。操作者を捕捉済みの一つのApplicationへ動的に差し替える仕組み、共有されたコンパイル結果、処理速度の改善を実現したとは扱わない。

## 変更前後

| 項目 | 変更前 | 今回 |
| --- | --- | --- |
| 経費の取得 | 4操作の単回取得をそれぞれResource化 | 共通Hookのload |
| 保存・再送 | 別々のHook評価でRepository・Actorを取得 | 一つのHookが同じ要求境界を捕捉 |
| 通知入力 | 単なる入力返却もResource | 通常のload |
| JSX登録 | 4つのOperationを列挙 | 操作オブジェクトの一覧から登録 |
| 業務関数・永続化 | 純粋関数、SQLite、CAS、receipt、outbox | 変更なし |

経費applicationのResource宣言は5個から0個、Context参照箇所は6から3へ減った。ファイルは52行から46行、差分は30行削除・24行追加。ただしこれは読みやすさや生産性の実測ではない。[計測値](research/react-langchain/authoring-pilot-measurements.json)は開始時のworking treeとの比較であり、以前からの未コミット変更を今回の成果に数えていない。

休暇承認も、単回取得のResourceと分散した保存・再送のHookをまとめた。queryのResourceは残した。会員登録は既存の通常Hook構成を確認し、トークン生成と依存する読み取りの間で取得結果を共有するResourceを残した。会員登録を今回新しく移行したとは扱わない。複数の取得や依存の共有がある場合、`needs`とResourceは引き続き有効である。

入力境界のRequest型、Repositoryの型、Action型引数などは残る。型注釈をすべて消すことは目的にしていない。任意の業務関数から取得対象・業務順序・配送先を自動推測する機能は追加していない。

## traceの意図した変更

単回取得のResourceを削除したため、`resource:expense-budget.approve.context`などのラッパーspanは消える。休暇の`resource:leave-approval-context`も同様。操作のload・execute・save、業務内部の`authorize-approval`・`approve`・`allocate-budget`、capture、実行中の通知は維持する。全traceの完全一致は主張しない。比較試験ではこのラッパー差だけを明示し、業務ルールの観測値を双方で検査する。

## 同じ期待値による比較

変更前の宣言を[baseline.tsx](../src/experiments/expense-budget/baseline.tsx)へ固定し、[比較試験](../src/expense-authoring-pilot.test.tsx)の同じ8契約を双方へ適用した。baselineは53行の比較用コピーで、削除成果ではない。二つの実行器を維持する構成ではなく、双方とも同じEffect基盤を使う。framework本体の実装変更・公開API追加は0件。

確認する契約は次のとおり。

- 純粋関数単独の結果と保存結果の一致、一回の保存、trace・capture・実行中通知
- 取得・認可・予算の失敗時の停止、Guard拒否時のreceiptを含むI/O禁止、例外の区別
- receipt挿入失敗による業務更新・監査・outboxのロールバック
- 通知失敗時の保存結果保持と通知だけの再配送
- コミット応答不明からreceipt回復し、再保存しないこと
- 同時重複要求の一回コミット、入力不一致の拒否
- 一つの宣言ツリーから並行要求へ別の操作者・入力・保存先を供給し、捕捉後の操作者変更が混ざらないこと
- 正常入力・成功・エラー型の推論と、不正な操作入力の型エラー

## 検証記録

実行ログはローカルの`artifacts/expense-authoring-pilot/`に保存した。

- root型検査、経費・休暇・登録の関連試験：成功
- 全体：1,413テスト成功、skip・失敗なし
- 配布物の三業務consumer：TS6/7・宣言生成・生成宣言からの利用、SQLiteの4統合試験、負例対照が成功
- 経費配布物consumer：変更前後の16契約と既存11試験、TS6/7・宣言生成・生成宣言からの利用、CAS欠落と仕様変更の負例対照を確認
- package公開境界、Effect inventory、docsのビルド・リンク・コード検査：成功

今回、実ブラウザ・workerd・D1の再検証や性能計測は実施していない。framework、Worker入口、DBアダプターは変更していないが、今回の成功をそれらの新しい実測として扱わない。以前の検証はそれぞれの記録を参照する。

## 判断と次の境界

単回取得のResourceを通常Hookへ戻す方針は、経費と休暇で型と永続化契約を保って成立した。会員登録へ一律に適用する必要はない。新しい公開概念を増やす前に、利用ガイドではこの通常Hookの形を基本とし、共有・依存取得が必要なときにResourceを導入するのがよい。

構成の不変データ化、詳細な構成診断、要求間で共有できるコンパイル、React経験者本人の初見評価は未完了。今回の試作だけで講演全内容への完全準拠や開発生産性を証明していない。npm公開・push・デプロイ・既存DBへの適用は行っていない。
