# Workersローカル実行確認

> 現在の公開型境界とWorkers配布物の検証は[統合後の整理](effect-followup.md)を参照。以下は初回統合時の記録で、当時のsource-only型検査と区別します。

> この本文は移行前の評価記録です。現在の未公開版は[Effect単一基盤](effect-unification.md)へ移行しました。過去の数値・判断を保存し、現在の結果と区別します。

2026-11-28。既定実行器とEffectアダプターは、ローカルのMiniflare/workerdで動作した。Cloudflareアカウントへのデプロイはしていない。

## 確認条件

- Miniflare 4.20260730.0、workerd 1.20260730.1。
- compatibilityDate: 2026-08-06。インストール可能だった最新バイナリは2026-11-28を拒否するため、エラーメッセージに示された対応上限を使用した。
- compatibilityFlags: []。nodejs_compatなし。Worker内でprocess/Bufferが存在しないことも確認。
- esbuildでソースのKoyuki・adapter・配送業務をブラウザ向けESMへbundle。外部importなし。配布物からのWorkers実行検証とは別である。
- 各HTTP要求内でRepositoryとApplicationを新規作成。モジュール変数に要求状態を保存しない。

2回のHTTP要求でそれぞれ次を検査し、200応答を得た。

- 既定/Effect：配送の国際便選択、commit、receipt再送、内部trace、capture、Guard拒否時のI/O禁止。
- Effect：Aだけ中断してBを保存、ExecutionAborted、Scope解放2回、Aの保存禁止。

`/tmp/koyuki-workers-check.log`に応答、`/tmp/koyuki-workers-workspace`に検証用ディレクトリを記録する。再実行：

```sh
# miniflareを一時ディレクトリなどへインストールしてから渡す。
node scripts/test-effect-workers.mjs /path/to/miniflare-workspace
```

## 型と未検証範囲

生成したWorkerの厳密な型検査は、Node型を使わずES2022+DOM、jsxFactory=h、allowImportingTsExtensionsで成功した。`/tmp/koyuki-workers-types-dom.log`を参照。

ES2022と@cloudflare/workers-typesだけの設定では、Effectの宣言にあるStorage/globalThis.cryptoとコアのglobalThis.performanceの型参照で失敗した。DOM型設定で通ることを、Workers専用型だけの対応完了とは扱わない。skipLibCheckやanyで回避していない。bindingsを持つ実アプリのwrangler生成型との組み合わせは今後の確認が必要。

メモリRepositoryを使用したため、永続性・D1・Durable Objects・本番Workers・ネットワーク・CPU制限・cold startは未検証。NodeのSQLiteアダプターをそのまま持ち込む検証ではない。アプリの保存はWorkers向けRepositoryを別に接続する必要がある。

公式資料：[Miniflare fetchイベントによる検証](https://developers.cloudflare.com/workers/testing/miniflare/core/fetch/)、[Workersベストプラクティス](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/)。
