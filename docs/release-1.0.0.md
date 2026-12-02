# 1.0.0（公開準備中）

1.0.0-rc.1からの安定版昇格候補です。まだ公開していません。以下の検査が終わるまで公開済みとは扱いません。

## RCからの変更

業務実行コード・公開型・依存・安定した操作名・receipt/outbox形式は変更しません。1.xの互換性契約は[API契約](api-contracts.md)、対応環境と制限は[公開条件](stable-release.md)および[RCの対応環境](release-1.0.0-rc.1.md)を引き継ぎます。

[公開RCの仕様変更試験](rc-policy-change-study.md)で、返金審査の追加と全額から段階的返金率への変更を確認しました。API追加は不要で、仕様変更時の追加接続・型注釈はありません。HookとRepositoryの戻り値注釈は必要な境界として記録しています。保守者AIの評価であり、人間や第三者本番運用の評価ではありません。

## 移行

RC.1からは公開後にパッケージの版だけを更新します。公開前は引き続きRC.1を使用してください。

```sh
# 1.0.0の公開と配布検証が完了した後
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

現在、同一候補SHAのCI・dry run・安定版公開・公開配布検証は未完了です。これらの結果を確認後に本資料を更新します。

## ローカル候補の確認

全642テスト、公開ポリシー25テスト、型・配置16テスト、配布内容検査、ドキュメント検査に成功しました。候補tarballと公開RC.1を比較し、distの58ファイルとexports/dependencies/peerDependenciesが一致しました。証拠はartifacts/release-1.0.0/です。同一SHAのCIと公開後検証は引き続き未完了です。
