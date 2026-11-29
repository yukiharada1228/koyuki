# 次alphaの公開候補 — 経費APIと永続回復

この文書は版更新前の案。確定したalpha.7候補と移行手順は[0.1.0-alpha.7](0.1.0-alpha.7.md)を参照。以下の版未更新の記述は当時の記録。

2026-11-29。**公開前のドラフト**。package.jsonの版・npmタグは変更していない。
2026-11-29にnpmを照会した結果は`alpha=0.1.0-alpha.6`、`latest=0.1.0-alpha.0`。`npm install koyuki`と`npm install koyuki@alpha`は同じではない。この候補はローカルtarballで試す。

## 変更

- Effectを唯一の実行基盤とする未公開版を、Hono・Workers・D1の経費APIへ接続。
- JSX・Context・Hooksで三操作を共有構成し、業務ルールは独立した純粋TypeScript関数として維持。
- 外部入力で検証済みExpenseId/ActorIdを作り、署名済みJWTから操作者を確定。
- CAS更新・receipt・outboxをD1の一つの原子的処理で保存。
- 保存応答不明とreceipt一時停止の回復、scheduled再配送、通知受信側の永続的な重複排除を検査。
- HTTPのサイズ超過応答を保持。receiptの照会失敗をmissingとして扱わず、StorageUnavailableとして返す。
- 通知受信Workerのinboxと通知レコードを同時保存。メール等の外部副作用は実装しない。
- 二Workerのdevとmigrationが異なるローカルD1を参照する問題を修正。保存先を明示し、README通りのCLI起動・HTTP操作も回帰検査へ追加。
- CIの独立jobで公開tarballから二Worker/D1の統合検証を再現。

この経費APIの作業によるKoyuki本体の新規公開APIはない。前段のEffect移行には実行器選択の削除などの破壊的変更があるため、[移行説明](../effect-unification.md)と[公開型の変更](../effect-followup.md)を合わせて確認する。業務関数へEffect固有の型注釈を要求しない。

## 試す

```sh
npm run test:expenses:workers
```

リポジトリから新しいプロジェクトへtarballをインストールし、TS6/7、宣言生成と宣言consumer、二Workerと二D1の実行を検査する。[手動操作手順](../../examples/expenses-workers/README.md)、[検証結果](../expenses-workers-validation.md)。

StorageUnavailableは未処理の証明ではない。同じrequestId・同じ入力で再送する。通知はat least onceであり、受信側の永続的な重複排除が必要。EffectだけでDBの原子性・冪等性を保証するわけではない。

## 判断

ローカル検証済みのalpha候補として扱える。本番運用可能性の保証や正式版の宣言はしない。`d489f6b`の[GitHub CIは全8 job成功](ci-validation-2026-11-29.md)。次版候補は0.1.0-alpha.7（alphaタグ）。公開前に版更新とその配布内容・リリースノートを最終確認する必要がある。GitHubへpush済みだが、npm公開・GitHub Release公開・クラウドD1作成・デプロイは行っていない。

未検証・運用側の残件：クラウドD1の実障害、認証基盤、実通知サービス、受信記録の保持期限、マルチテナント、配送順序、lease/backoff/dead letter、負荷と監視。これらをSDKが自動保証すると説明しない。
