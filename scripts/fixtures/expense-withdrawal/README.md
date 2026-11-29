# 公開alpha.8を使う経費取り下げconsumer

リポジトリのルートで `npm run test:expenses:withdrawal:package` を実行する。

既存の `examples/expenses-workers` を新しい一時ディレクトリへ配置し、`change.patch` を適用する。SDKはnpmから固定alpha.8をインストールする。生成プロジェクトへのパスは `artifacts/expense-withdrawal-latest.txt`。元サンプルや既存DBは変更しない。

- `change.patch`: 利用者側のdomain/application/HTTP/イベント受信の変更差分。
- `pure-types.ts`: Applicationなしの業務試験と公開型の正例・負例。
- `probe.tsx`: ローカル試験専用のtrace/capture・障害注入・共有Application検証。production workerへ含めない。
- `shared-application.tsx`: 同じApplicationで信頼済みのActor・入力・保存先を要求ごとに選ぶ実装例。

保存・再送・SQL・JWT・outboxの既存実装を再利用し、独自ランナーを作らない。SDKのAPI改善はこのconsumerへ混ぜない。

業務仕様・版の扱い・検証・AI試用評価は [評価記録](../../../docs/expense-withdrawal-study.md) を参照。npm公開・push・本番デプロイは行わない。
