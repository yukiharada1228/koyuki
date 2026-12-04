# npmリリース運用

## 現状と変更

2026-12-05時点でnpmの `koyuki@1.0.0`、`latest=1.0.0`、
`alpha=0.1.0-alpha.13`、`rc=1.0.0-rc.1` を確認した。
GitHubの `npm` Environmentはmainブランチだけを許可している。
1.0.0のOIDC公開記録は [公開結果](../docs/release-1.0.0.md) を参照。
今回、npmへの新しい版の公開やタグ変更は行っていない。

[参照元のリリース運用](https://github.com/videoq-jp/langchainjs-cloudflare/blob/main/.github/releases.md)
にならいRelease Pleaseを追加した。既存のDependabot、CodeQL、Dependency Review、
main保護と公開時の検証を利用する。参照元の組織専用AppやMerge Queueはコピーしない。

## 通常の流れ

1. PRタイトルをConventional Commits形式にし、Squash mergeする。
   `fix:` / `perf:` はpatch、`feat:` はminor、`feat!:` や
   `BREAKING CHANGE:` はmajor。`docs:` / `ci:` / `test:` / 通常の `chore:`
   は単独ではリリースしない。実行時依存の修正は `fix(deps):` を使う。
2. mainのpush Checks成功後、Release Pleaseがバージョン・lockfile・CHANGELOGのPRを作成する。
3. リリースPRのCIと変更内容を確認して、メンテナーが通常のPR手順でマージする。
   リリースPRの自動マージは今回の実装に含めない。
4. mainのpush Checks成功後、Release Pleaseが `vX.Y.Z` とGitHub Releaseを作成する。
5. 同じmainコミット・公開タグ・GitHub Releaseを確認して `publish.yml` をdispatchする。
   公開済み版なら再公開せず、未公開の間は次のリリースPRを作成しない。

毎時17分の再確認と手動dispatchも利用できる。npm障害は未公開とみなさず失敗する。
公開対象がmainより古い場合は自動公開しない。古い版を公開するためにゲートを緩めず、
mainの変更とリリース版を確認する。既存のalpha/rcは引き続き手動公開で扱う。
bootstrapは既に公開済みの1.0.0ソースSHAを起点とする。

## 初回の有効化

2026-12-05、既存の `yukiharada1228-maintenance-bot`（App ID `5535864`）を
koyukiだけにインストールし、`RELEASE_APP_ID` と `RELEASE_APP_PRIVATE_KEY` を登録した。
koyukiだけを対象にContents / Pull requests / Issuesのwrite権限を持つ短命トークンの発行を確認した。
以下は設定を復元する場合の手順。

1. 対象を `yukiharada1228/koyuki` だけに限定したGitHub Appをインストールする。
   Repository permissionsはContents、Pull requests、Issuesをread/write、Metadataをreadとする。
   main保護のbypassには登録しない。
2. Repository Variable `RELEASE_APP_ID` とSecret `RELEASE_APP_PRIVATE_KEY` を設定する。
   個人PATやnpm tokenを代用しない。Appの秘密鍵はGitHub Secretsで管理し、漏洩時は失効・交換する。
3. npmのkoyuki SettingsでTrusted Publisherが以下と一致することを確認する。

   | 項目 | 値 |
   | --- | --- |
   | Organization/user | `yukiharada1228` |
   | Repository | `koyuki` |
   | Workflow filename | `publish.yml` |
   | Environment | `npm` |

4. Repository Variable `RELEASE_AUTOMATION_ENABLED=true` を設定し、Releaseをmainから実行する。
   App設定・秘密鍵登録は確認済み。
   npm側は2026-12-05に管理画面で上表との一致とStatus Validを確認済み。

AppトークンでPRを作成することでCIが起動する。GITHUB_TOKENで作ったPRでは
通常のpush/PRイベントが連鎖しないため、黙ってGITHUB_TOKENに代替しない。
ReleaseからPublishへのworkflow_dispatchにはそのイベントが許可されたGITHUB_TOKENを使う。

## OIDCと権限

GitHub ActionsのOIDC発行元からnpmのTrusted Publishingへ認証し、npm publishを行う。
信頼する実行元は上表のrepository/workflow/environmentに限定する。
OIDCのaudienceと署名・有効期限の検証はnpm CLIとnpm側に任せ、自作JWT検証は行わない。
OIDCトークンと交換後の認証情報の期限はサービス側の値に従い、固定時間とは仮定しない。

ビルド・依存インストールはOIDC権限のないprepareジョブで行う。
publishジョブだけが `id-token: write` を持つ。検証スクリプトはビルドartifactからではなく、
workflowの確定したmainコミットからcheckoutして実行する。同じrunのtarballについてSHA-512と
commit/version/channelを照合し `--ignore-scripts` で公開する。長期npm tokenは使わない。
公開後はtarballのハッシュ、対象dist-tag、他のalpha/rc/latestタグが変わっていないことを検証する。
公開時のprovenanceはTrusted Publishingが生成する。
異なるrepo/Environmentからの拒否の実環境試験や、今回の変更後の公開試験は未実施。

## 停止・復旧

`RELEASE_AUTOMATION_ENABLED=false` で新しい自動リリース処理を止める。
実行中のRelease/PublishはActionsから別途キャンセルする。
手動のPublishはこの変数に依存せず、既存の厳密なmain/Checks/版/channel検証を維持する。

公開失敗時はnpmの版・dist-tag・Actionsのrelease.jsonとハッシュを調べる。
公開済みなら同じ版で再公開しない。未公開なら、設定やCIを直しmainから再実行する。
GitHub Release作成後の失敗は毎時の再確認で再試行する。

参考: [Release Please](https://github.com/googleapis/release-please-action)、
[npm Trusted Publishing](https://docs.npmjs.com/trusted-publishers/)。
