# 次alpha候補のGitHub CI検証

2026-11-29。対象repositoryは`yukiharada1228/koyuki`、ブランチは`main`。npm公開・GitHub Release公開・本番deployは行わない。

## 最初の実行と修正

[Checks 46220994661](https://github.com/yukiharada1228/koyuki/actions/runs/46220994661)の対象は`4b6a39be116ff269a475b1100524700732c9e72e`。このpushには前段のEffect統合`24b65c0`も含む。

経費APIとcoreのWorkers検証は、業務・型・workerdの検査後に、保存先`artifacts`が存在せずENOENTで失敗した。ローカルに残るディレクトリへ依存していた。両検証スクリプトで保存前にrecursive mkdirを実行するよう修正した。期待値・型検査・業務契約は緩めていない。

修正コミットは`d489f6b841fb40a62f02b51f6e7c1baad040185d`。配布用`README.txt`に残っていた「外部依存ゼロ」も、Effectと型用schema specの依存へ訂正した。

修正後の2スクリプトは、git archiveから作った別々の作業ディレクトリで、artifacts不在からローカル再実行して成功した。既存の作業ツリーのartifactsや保護対象生成物は削除していない。

## 修正後のCI

[Checks 46221208022](https://github.com/yukiharada1228/koyuki/actions/runs/46221208022)、対象SHA `d489f6b841fb40a62f02b51f6e7c1baad040185d`。

全8 jobがcompleted / success。Ubuntu runner、Node 26.13.1で実行。

| Job | 結果 |
| --- | --- |
| [Installed consumer and policy change](https://github.com/yukiharada1228/koyuki/actions/runs/46221208022/job/141216155414) | success |
| [Installed Hono / Workers / D1 expense API](https://github.com/yukiharada1228/koyuki/actions/runs/46221208022/job/141216155661) | success |
| [Core and portable package](https://github.com/yukiharada1228/koyuki/actions/runs/46221208022/job/141216155680) | success |
| [Installed registration adapter](https://github.com/yukiharada1228/koyuki/actions/runs/46221208022/job/141216155720) | success |
| [Installed prisma adapter](https://github.com/yukiharada1228/koyuki/actions/runs/46221208022/job/141216155736) | success |
| [Installed expense budget and policy change](https://github.com/yukiharada1228/koyuki/actions/runs/46221208022/job/141216155759) | success |
| [Installed TypeScript 6 consumer](https://github.com/yukiharada1228/koyuki/actions/runs/46221208022/job/141216155776) | success |
| [Lecture record consistency](https://github.com/yukiharada1228/koyuki/actions/runs/46221208022/job/141216155796) | success |

この記録を追加する後続コミットでも、同じChecks workflowの完了結果を確認する。後続のSHAとrun URLは完了報告に示す。

## 公開候補と配布内容

npmを読み取り専用で確認した結果、alphaタグは`0.1.0-alpha.6`、latestタグは`0.1.0-alpha.0`。公開版一覧にalpha.7はなく、次版候補を**0.1.0-alpha.7 / alphaタグ**とする。バージョンとタグの変更・公開は別作業であり、今回実行しない。

現在のpackage.jsonのままでdry-runした配布物は84 files、70769 bytes（unpacked 293516 bytes）。版を変更するとサイズは変わり得る。含むものはdist、package.json、README.md、README.txt、LICENSEだけ。公開入口はroot、experimental、testing。実行時依存はEffect 4.1.7、公開型用に@standard-schema/spec 1.1.0。開発依存やsample、ローカルDB、秘密、artifactsは含めない。

JSX/Context/Hooksの業務宣言と純粋な業務関数を維持する。実行器選択削除等の破壊的変更は[移行説明](../effect-unification.md)に従う。npmの公開済みalpha.6を、この候補と同じ実装として扱わない。

## 検証の範囲

ローカル検証とGitHubのUbuntu/Node 26 CIは、公開tarball・TypeScript 6/7・workerd・ローカルD1・サービスbindingを扱う。Cloudflareへdeployした検証ではなく、クラウドD1の実障害・外部通知・本番cron運用を保証しない。初見の人間による使いやすさ評価も未実施。

公開前には版更新、配布内容の再確認、リリースノートの確定と明示的な公開操作が残る。受信記録保持・認証基盤・負荷監視等の運用責務はSDKに委譲できない。
