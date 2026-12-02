# API Reference

Koyukiの構成とライフサイクルは実Reactのみです。Context・useState・useEffectはreactから利用します。

## Reactと業務の接続

[Reactの構成と操作](/reference/react-server)で全体像を確認し、[createServerRoot](/reference/react-server/createServerRoot)・[defineServerOperation](/reference/react-server/defineServerOperation)・[ServerOperation](/reference/react-server/ServerOperation)で引数・戻り値・エラーを調べられます。

## 独立した業務関数

[Workflow](/reference/workflow)で業務関数を合成し、[Result](/reference/result)で失敗を値として扱います。[検証と明細の集約](/reference/validation)で複数の検証をまとめ、[Action・Process・業務宣言](/reference/pipelines)で取得・計算・保存を接続します。

## 保存・検証・公開API

[保存と実行の契約](/reference/contracts)、[Schemaとテスト](/reference/tooling)、[公開API一覧](/reference/catalog)へ進んでください。

[永続再送の境界](/reference/contracts#永続再送)を確認してから、保存・再送を組み立ててください。

[1.xの互換性方針](/reference/contracts#1-xの互換性方針)では、今後維持する公開型・振る舞いと、Repositoryや利用者側の責任を分けています。現在のalphaに安定版の保証を遡及するものではありません。

旧版から変更する場合は[開発版への移行と制約](/reference/migration)を確認してください。

[Workersでの実行](/reference/workers)では、検証した互換設定・公開importの型検査・ローカルworkerdの結果と制約を説明します。
