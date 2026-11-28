# Standard SchemaとValibotを使う予約例

開発版の`schemaParser`を使うため、公開済みalpha.6では実行できない。
リポジトリのルートで`npm ci && npm run test:schema:package`を実行する。
隔離された別プロジェクトへ開発tgzとValibotをインストールし、TS6/7の型検査・宣言生成と`verify.ts`を実行する。

`booking.tsx`は入力・認証済みID・DB復元をスキーマで検証し、業務の所有者確認と状態遷移を独立したWorkflowに残す。`verify.ts`は不正入力時のI/O禁止、異なるIDの取り違え、復元失敗、業務拒否、保存失敗、重複操作を検査する。

このRepositoryの宣言は保存時の競合をResultとして扱えるが、例のメモリアダプターはCAS・transaction・永続的な再送記録を提供しない。設計と採用判断は元リポジトリの`docs/library-adoption.md`を参照する。
