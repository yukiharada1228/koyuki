# 1.0.0

1.0.0-rc.1から安定版へ昇格し、npmのlatestタグへ公開しました。alpha・rcタグは保持しています。

## RCからの変更

業務実行コード・公開型・依存・安定した操作名・receipt/outbox形式は変更しません。1.xの互換性契約は[API契約](api-contracts.md)、対応環境と制限は[公開条件](stable-release.md)および[RCの対応環境](release-1.0.0-rc.1.md)を引き継ぎます。

[公開RCの仕様変更試験](rc-policy-change-study.md)で、返金審査の追加と全額から段階的返金率への変更を確認しました。API追加は不要で、仕様変更時の追加接続・型注釈はありません。HookとRepositoryの戻り値注釈は必要な境界として記録しています。保守者AIの評価であり、人間や第三者本番運用の評価ではありません。

## 移行

RC.1からはパッケージの版だけを更新します。

```sh
npm install koyuki@1.0.0 react@19.3.1
```

alpha.12以前の型変更と旧入口からの移行は[移行Reference](../website/content/reference/migration.md)を参照してください。認証、DB原子性、CAS、永続receipt/outbox、通知先の冪等性はadapter側の明示的な契約であり、安定版への昇格で自動保証されるものではありません。

## 公開前後のゲート

- 同じ候補SHAで既存Checks全体を成功させる。
- RCと候補のdist実行/宣言ファイル、exports、依存を比較する。
- 版番号1.0.0・channel latest・publishConfig.tag latestを一致させる。
- OIDCの既存publish.ymlを使用し、dry runを先に成功させる。
- publish artifactのSHA・版・channel・ハッシュを照合してから公開する。
- 公開後はlatest=1.0.0、alpha/rcタグ不変、公開tarballのハッシュ・provenanceを確認する。
- 公開配布物だけでReact/型/生成宣言、予約・返金、Workers、Quick Start、教材を再検査する。

同一候補SHAのCI、dry run、OIDC公開、公開配布検証は完了しました。結果を以下へ記録します。

## ローカル候補の確認

全642テスト、公開ポリシー25テスト、型・配置16テスト、配布内容検査、ドキュメント検査に成功しました。候補tarballと公開RC.1を比較し、distの58ファイルとexports/dependencies/peerDependenciesが一致しました。証拠はartifacts/release-1.0.0/です。

## 公開結果

- 公開ソース：`1f9248adf81c4e572adf78bf4f155a50d98ebb90`
- [同一SHAのChecks成功](https://github.com/yukiharada1228/koyuki/actions/runs/46935664337)
- [dry run成功](https://github.com/yukiharada1228/koyuki/actions/runs/46937267314)
- [OIDC公開・ハッシュとタグの照合成功](https://github.com/yukiharada1228/koyuki/actions/runs/46937587288)
- npm：latest=`1.0.0`、alpha=`0.1.0-alpha.13`、rc=`1.0.0-rc.1`。

公開tarballのSHA-512は公開ジョブのartifactと一致しました。provenanceの記録は公開ソースSHAを参照しています。独立した署名検証まで行ったとの主張ではありません。registryへの反映には数分かかりましたが、再公開していません。

公開 `koyuki@1.0.0` を用い、次の6つの独立consumer検証が成功しました。checkoutのソース参照やパスaliasを使っていません。

1. React 19.3.0/19.3.1 × TS6/7 × 開発/本番、公開型と生成宣言client。
2. 予約・返金の29契約をTS6/7・開発/本番で検査。CAS・receipt・outbox・応答喪失・プロセス再起動回復。
3. Workers専用型TS6/7・生成宣言、ローカルworkerd/D1の開発/本番。並行24要求、操作者分離、trace/capture、DB回復等。
4. Quick StartのTS6/7と生成宣言client。
5. 掲載教材とREADMEの業務コード、型・IDの誤用拒否、独立した純粋関数。
6. React予約サンプルのTS6/7・生成宣言・SQLite実行。

実行ログ・registryメタデータ・公開tarball・provenance記録は `artifacts/release-1.0.0/` に保持しています。予約consumerは `artifacts/booking-alpha11-consumer-kk2k9i/consumer`、Workersは `artifacts/react-workers-package-5sn5rz/`。新規返金審査の証拠はRC試験記録とCIの成果物へ分離しています。

サポート範囲はRCから拡張していません。実ブラウザのサイト回帰とSDKの任意ブラウザ対応、ローカルWorkers/D1と本番デプロイ、人間の初回利用とAI評価を区別します。本番デプロイは行っていません。
