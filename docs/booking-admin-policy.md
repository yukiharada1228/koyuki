# 予約の期限例外を業務関数へ追加する

公開alpha.12のAPIだけで、予約所有者が管理者の場合に限り、期限を超えてキャンセルできるようにしました。SDK・公開API・依存・三つの操作宣言・Repositoryは追加変更していません。これは保守者による仕様変更の評価です。別AIや人間による新たな初回試用ではありません。

## 業務仕様

| 条件 | 結果 |
| --- | --- |
| 所有者・member・期限内（ちょうどを含む） | キャンセル可 |
| 所有者・member・期限後 | TooLate |
| 所有者・admin・期限後 | キャンセル可 |
| 他の所有者 | adminでもForbidden |
| キャンセル済み | adminでもAlreadyCancelled |
| version不一致 | adminでもConflict |

今回の「管理者」は期限の例外だけです。他人の予約の代理キャンセル権限、開始時刻以降の別制約、管理者への昇格手続きは追加していません。期限の例外には開始後も含みます。必要なら開始済み予約を別の状態・ルールとして定義します。

## 変わった接続と変わらない接続

[domain.ts](../scripts/fixtures/booking-alpha11-study/domain.ts)のLoadedに`actorRole: 'member' | 'admin'`を加え、validate内の期限判定だけを条件付きにしました。authorizeの所有者・状態・version検査は共通のままです。純粋なWorkflowをReactやDBなしで呼ぶことも変わりません。

[app.tsx](../scripts/fixtures/booking-alpha11-study/app.tsx)のBookingServiceへ`actorRole` propsを追加し、省略時はmemberです。同じContextとuseBookingHandlerから既存use caseへ渡します。useMemoの依存にも含めます。admin用の操作宣言、Hook、JSX登録、保存・再送処理は複製していません。render中に行うのは設定検証と宣言構築であり、業務I/Oはexecute後です。

[use-case.ts](../scripts/fixtures/booking-alpha11-study/use-case.ts)の追加引数は型付きactorRoleで、省略時はmemberです。これはサンプルの業務APIで、Koyukiの新しい公開APIではありません。Roleの閉じたUnionと外部値の検証も業務モデル側の責務です。

操作者とroleは認証側で確定した値を供給します。ContextやparseRoleは、その人物が本当に管理者かを検証する認証基盤ではありません。

## HTTP境界

[http.tsx](../scripts/fixtures/booking-alpha11-study/http.tsx)のauthenticateは、検証済みセッションから得た`{ id, role }`またはnullを返します。戻り値をunknownとしてparsePrincipalで構造・ID・roleを検証してからrootを作ります。不正なprincipalはreceiptを含む業務I/Oの前に401で拒否します。

HTTP本文にactor・role・actorRoleを指定しても、操作のparseCommandが除外します。HTTPアプリ共通propsからactorRoleを受け取る構成もやめ、認証結果のroleを最後に供給します。要求ごとにrootを分け、共有Providerを現在のユーザーへ書き換えません。

このサンプルの認証コールバックは、従来の文字列IDからprincipalオブジェクトへ変わる破壊的変更です。serve.tsxの固定トークンはローカルデモ専用で、実認証ではありません。demo-aliceとdemo-bobはmember、demo-alice-adminはaliceのadminを模擬します。外部公開する認証方式ではありません。

## 保存・再送の意味

Repository、CAS、receipt、outbox、イベントID・配送契約は変更していません。actor IDとrequestId・操作内容で保存済み要求を特定するため、権限や期限が後から変わっても、同じ要求は元の結果をreplayedとして返します。権限を下げた後の再送は、新しいキャンセル許可ではなく、既にcommitされた操作の照会です。

roleをrequestIdのfingerprintへ加えたり、新しいIDで同じ操作をやり直したりしません。別の新規要求は現在のroleで業務判定します。管理者の期限例外の理由・実行時roleを永続監査として記録する機能は今回追加していません。必要な場合は業務監査の保存契約を別途設計してください。

## 検証

`node scripts/test-booking-alpha11-study.mjs`は独立consumerへ配布パッケージを入れ、TS6/7、宣言生成、生成宣言consumer、開発/本番で各21テストを実行します。今回5件を追加し、既存の意味を維持しています。

- 純粋な管理者ルールと、所有者・状態・version・不変性。
- role props更新後の期限例外と、降格後のreceipt再送・一回だけの保存。
- 同時要求のmember/adminの分離。
- HTTP本文による昇格の拒否、不正principalでの業務I/O禁止、認証済みadminの成功。
- 読込み途中でadminのrenderがcommitしても、開始済みmember操作は元の権限で失敗し、次の操作だけ新しい権限を使う。

既存の保存失敗・通知失敗、CAS、同時重複、入力不一致、receipt失敗時rollback、DB再接続、trace/captureの試験も通過しました。最初の追加テストにはnullable traceの扱いの誤りがあり、型検査で検出して修正しました。失敗ログも残しています。

証拠は`artifacts/booking-admin-policy/`、成功したconsumerは`artifacts/booking-alpha11-consumer-RYxlhQ/`です。SQLiteは新しい検証用DBであり、既存DBへ適用していません。

過去のalpha.12別AI評価を遡及変更しないため、prepare-booking-authoring-study.mjsは元のコミット5e5251ff8472950a16279a2ab26edd483127b2ecの業務ソースを明示的に使います。文書snapshotとpackage-lockは準備時点で凍結します。再現にはそのコミットを含むGit履歴が必要です。

ローカルの全641テスト、型・配置検査、docsの86テストは成功しています。さらにnpmの公開alpha.12を直接インストールしたconsumerでも、同じ21件×TS6/7×開発/本番・宣言生成・生成宣言consumerを確認しました。SDKを変更せず実装できたことの検査です。

前の文書修正コミットのCIは、ブラウザ検査が古い「未公開」本文を期待して失敗しました。公開alpha.12と実行例の存在を両方確認する期待値へ修正し、検査を削除・skipしていません。ego-browserでも公開版案内とcommitted/replayed・attempt:nullの説明が描画されることを確認しました。全ブラウザ回帰とWorkersは、変更後のGitHub Checksで確認します。本番環境へのデプロイやnpm公開は不要です。
