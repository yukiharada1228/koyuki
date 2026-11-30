# Workersでの実行

この開発版は、Node互換を無効にしたローカルworkerdで、実ReactのContext・Hooks・操作登録と、Effectによる業務実行を検証しています。本番のCloudflareへのデプロイ検証ではありません。

## 検証済みの設定

次は検証プロジェクトの実際の設定です。worker.tsは検証fixtureの入口で、業務アプリケーションや認証サーバーではありません。

<!-- example:react-workers-config -->

互換日付が2026-08-04以降の場合、Node互換は既定で有効です。Web標準のみで実行するには、no_nodejs_compatとno_nodejs_compat_v2の両方が必要です。片方だけを無効にした構成とは区別します。[Cloudflareの互換フラグ仕様](https://developers.cloudflare.com/workers/configuration/compatibility-flags/#nodejs-compatibility-flag)を確認してください。

現在、Node互換v2を有効にした設定では、並行するReact rootの開始時に要求が完了せず、workerdに打ち切られる現象を再現しています。その設定を対応済みとは扱いません。検証したWeb標準設定では、React本来の非同期commitを維持しています。独自スケジューラーやグローバルの代替タイマーは追加していません。

## 要求ごとに構成と操作者を所有する

Actorや入力をモジュールの共有変数へ置きません。要求の中でrootを作り、renderAsyncをawaitしてから操作を実行し、finallyでunmountAsyncします。[部品・Context・Hooks](/learn/react)と同じ組み立て方です。

renderのcallback版は更新を予約します。呼ぶだけで登録が完了したとは扱わず、操作の呼出し前にcommitを待ちます。React stateを、要求をまたぐ永続状態やDBの代わりにしません。

## 配布物から再現する

リポジトリのルートで実行します。

```sh
npm ci
npm run test:workers
```

このコマンドは、現在のtarballを独立プロジェクトへインストールし、公開importだけで型検査・宣言生成・workerdでの実行を行います。Wranglerはlocalモードで起動し、検証後に終了します。新しい検証プロジェクトとログはartifactsへ保存します。npm公開・本番デプロイ・実DBへの接続は行いません。

| 検査 | 確認すること |
| --- | --- |
| TypeScript 6.0.3 / 7.0.2 | 入力・戻り値・業務エラー、IDの取り違えの拒否 |
| 宣言生成と利用 | 生成した宣言からも操作入力が維持される |
| Workers専用型 | libはES2022、DOMライブラリ・Node型を追加せずskipLibCheckも使わない |
| Wrangler生成型 | 実際の設定から生成したランタイム型でも検査する |
| 並行HTTP | 開発・本番モードで各24件の要求の操作者と入力が混ざらない |
| 業務実行 | 失敗時の保存禁止、内部trace、選択値capture |
| Reactの寿命 | useEffectの登録とcleanup、rootの終了 |
| 経費の教材 | 申請・承認・取り下げ・再送が同じ公開APIで動く |
| ローカルD1 | 状態・receipt・outboxの原子保存、SQL失敗時のrollback、HTTP競合 |
| workerd再起動 | 永続receiptから回復し、業務のload/saveを再実行しない |

React自身が持つ型定義は必要です。@types/reactのglobal.d.tsも読み込まれますが、TypeScriptのDOMライブラリを加えて通した結果とは区別しています。

## 検証した組合せと制約

React 19.3.1、react-reconciler 0.34.0、Wrangler 4.169.1、workerd 1.20261127.1で確認しました。Wranglerが使用するMiniflareは5.20261127.1-betaです。これを安定版Miniflareの検証と呼びません。

経費はメモリとローカルD1の両adapterで検証しています。コミット後の応答喪失はRepository境界での故障注入であり、実ネットワークの切断ではありません。通知先は同じローカルD1内の別表で模擬しています。[D1の教材と検証範囲](/learn/persistence)を確認してください。エッジ本番環境、外部HTTP受信先、Node互換v2が必要な依存との組合せは未検証です。
