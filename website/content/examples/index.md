# 経費の申請・承認・取り下げ

## 申請と承認

公開alpha.8で申請・上長承認・経理承認を実装できます。申請時に承認ルートを保存するので、その後の設定変更で既存申請の経理承認を飛ばしません。

## 取り下げ

本人だけがsubmittedまたはmanager-approvedからwithdrawnへ進めます。直前の情報をpreviousとして保持し、取り下げ後の承認・差し戻しを拒否します。取り下げは利用者側の業務追加であり、alpha.8 SDK自体へのAPI追加ではありません。

## 実行して確かめる

```sh
npm run test:expenses:workers
npm run test:expenses:withdrawal:package
```

二つ目は現在のリポジトリにある試用スクリプトです。公開alpha.8だけを別プロジェクトへインストールし、業務変更パッチを適用して実D1で試します。npmパッケージに業務サンプルを同梱しているという意味ではありません。

## 競合・再送・通知

取り下げと承認の競合ではCASにより一方だけが確定します。同じrequestIdの再送は保存済み結果を返します。通知はoutbox経由で再配送し、受信側の記録で重複効果を防ぎます。

<a href="/records/expense-withdrawal-study.md" download>試用・制約の記録をダウンロード</a>

## 手を動かして学ぶ

[経費を7段階で実装する](/learn/expenses/state)。掲載コードは同じ実行可能ソースから取り込み、`npm run test:docs:examples`でTS6/7と実行を検証します。永続化の完成形は公開alpha.8の取り下げconsumerで検証します。
