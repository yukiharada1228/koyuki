# #9 / #10–#13 対応記録

2026-11-29。既存の未コミット変更を維持して、#10→#11→#12→#13の順に対応した。以下はローカル対応時の記録。後続のレビュー用pushについては末尾を参照。GitHub mainやnpm alpha.8へ反映したとは扱わない。

| Issue | 対応 | 証拠 |
| --- | --- | --- |
| #10 | 4入口156 exportを棚卸し、全て説明先と生成宣言へ接続。固定alpha.8との型差分を表示。欠落・未更新をCIで検出。保存/通知/中断/再送の共通契約を説明 | `website/api-inventory.json`、`alpha8-api-baseline.json`、`alpha8-api-diff.json`、`scripts/docs-api-inventory.mjs`、Reference各ページ |
| #11 | 経費を7段階で実装するLearn。目的・実コード・実行コマンド・期待結果・次へのリンク。メモリと実DBの保証を区別 | `website/examples/expense-lesson.tsx`、`website/content/learn/expenses-*.md`、`scripts/test-docs-examples.mjs`、公開alpha.8 withdrawal consumer |
| #12 | react.devとの差分表、基準4画像、同じ24検査をEgo LiteとCI Chromiumへ接続。検索フォーカス・順位・フォーカス表示・ソースリンクを修正 | [差分とブラウザ検査](docs-browser-regression.md)、`website/tests/`、`.github/workflows/checks.yml` |
| #13 | 会話を継承しないAI試用、固定課題、解答差分、独立の期待値、ヒント・曖昧さ・限界を保存。教材の取込とReceipt案内を修正 | [独立AI試用記録](authoring-study-issues.md)、`scripts/fixtures/authoring-study/`、`scripts/test-authoring-study.mjs` |

## 検証

- 型検査、全1,413テスト：成功、skipなし。
- docs API対応・ビルド・サイト型検査・内部ページ/見出しリンク検査：成功。
- 別プロジェクトの開発tarballと公開alpha.8で、教材の公開import・TS6/7・宣言生成・宣言経由利用・負例型・実行：成功。
- 三業務配布物のTS6/7・SQLite・正例/負例対照：成功。
- 公開alpha.8 withdrawal consumerのWorkers専用型・ローカルworkerd/D1・障害と再接続：成功。意図した障害注入のエラーログはテスト失敗ではない。
- Ego Lite実ブラウザ24項目、desktop/mobile・light/dark4画像：成功。
- 独立AIの初回と仕様明確化後をTS6/7で再現。型が通る認可欠落を業務契約で拒否：成功。
- package公開境界とgit diff --check：成功。

検証ログは`artifacts/issues-9-13/`。過去の証拠は上書きせず、失敗した中間検査も保持する。追加したGitHub CIジョブはpush禁止に従い未実行。PlaywrightのCI adapterをローカルで別ブラウザとして実行したとは報告せず、今回の実ブラウザはEgo Lite。基準画像は画素一致の自動判定ではなく、幅・テーマを固定したレビュー基準。

## 残る範囲

React公式ブランドやDOM/再描画の互換、任意関数から業務仕様の自動推測、exactly-once配送、人間の学習しやすさ評価は提供・実証していない。スクリーンリーダーによる人間の評価、全WCAG適合も未確認。参考サイトの構文色分け、オンラインsandbox、スクロール位置によるTOCの自動選択は対象外・未実装として記録した。

公開・push・デプロイを許可しないIssueの制約を維持する。したがってコードを参照できるコミットとGitHub上の最終CI結果はまだなく、Issueへはローカル対応の記録を追記し、マージ済みとしてクローズしない。


## レビュー用ブランチへの移行

後続の「進めて下さい」により、コミット・ブランチへのpush・PR作成・CI確認まで進めた。[PR #14](https://github.com/yukiharada1228/koyuki/pull/14)の`feat/react-authoring-docs`でレビュー可能。上記のpush禁止は初回のローカル作業範囲の記録であり、今回のブランチpushは後続指示による。npm公開・本番デプロイは引き続き行わない。

GitHub CIの現状はPRのChecksが正本。マージやIssueのクローズを先に完了扱いにしない。PRは#9〜#13を参照し、マージ時に解決する設定とした。元からのデモ出力10ファイルはコミットせず、ローカルに保持している。
