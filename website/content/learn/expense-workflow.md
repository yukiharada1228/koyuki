# 申請・承認・取り下げ

小さい経費例を、三つの業務操作へ広げます。業務関数はReactの外へ置き、共通の取得・保存・再送はカスタムHookから接続します。基本例は公開alpha.12で検証しています。未公開の型修正は移行ガイドで区別します。

## 状態と許可を決める

この教材では、本人が下書きを申請し、指定された上長が承認します。本人の取り下げは申請済みの間だけ可能です。承認済み・取り下げ済みは終了状態とし、再申請は扱いません。

| 現在の状態 | 本人の申請 | 上長の承認 | 本人の取り下げ |
| --- | --- | --- | --- |
| draft | 成功 | 拒否 | 拒否 |
| submitted | 拒否 | 成功 | 成功 |
| approved | 拒否 | 拒否 | 拒否 |
| withdrawn | 拒否 | 拒否 | 拒否 |

これらはKoyukiが推測する条件ではありません。状態・権限・承認限度額を業務関数で定義します。

## 入力を検証し、純粋関数を合成する

ValibotでExpenseIdとActorIdを区別します。parseRequest/parseActorが検証済みの値を返すので、利用側で無検証の型アサーションを書く必要はありません。Actorは認証結果から構築します。リクエスト本文のroleを信頼して認証の代わりにしないでください。

失敗はResultで返し、成功時だけ次のステップへ進みます。取り下げでは、申請時の情報をpreviousへ保持します。新しい状態を生成し、入力を書き換えません。

<!-- example:expense-domain -->

## 共通の接続をカスタムHookへまとめる

createExpenseCommandは、既存のbindMutation・defineAction・withReplayを接続します。独自の実行ループは作りません。I/O、失敗停止、内部ルールのtraceは既存のEffect基盤を使います。

useExpenseCommandがContextからRepositoryと操作者を読みます。Expensesは三つの操作を同じ部品で登録し、approvalLimitをpropsで設定します。限度額を変えるために業務関数そのものを書き換える必要はありません。

<!-- example:expense-application -->

## 他の部品と同じrootへ組み合わせる

`ExpenseService`はRepository・認証済みのActor・通知関数をpropsで受け取る普通のReactコンポーネントです。アプリ側がrootを作り、別の業務部品とJSXで並べられます。`startExpenseService`は経費だけを動かす際の開始用ヘルパーで、この同じ部品を使います。

次の部品は、経費と独立した診断操作の構成を宣言します。取得や保存をレンダー中に呼ばず、実行時に登録済みの操作へ配送します。

<!-- example:expense-composition -->

`ExpenseApplication`は教材のReact部品です。既存の`ExpenseService`のpropsを`ComponentProps`で引き継ぎ、同じ通知・Repository・操作者の型を保って合成します。アプリが所有するrootへこの部品を渡します。構成しただけでは、経費の取得や保存を開始しません。[実行と検証のソース](/sources/expense-verify-composition.tsx)で、renderと診断では経費I/Oがなく、申請の明示実行時に一度だけ保存することを確認しています。

操作名はroot内で一意である必要があります。同じ`ExpenseService`を同じrootへ二つ登録することはできません。ProviderやReactのkeyは操作名の名前空間ではありません。異なる操作者の処理は、これまでどおりrootか要求境界で分離します。

## 既存部品と自分のProviderを組み合わせる

保存しない申請プレビューを追加する場合も、既存の`ExpenseService`を変更する必要はありません。アプリ側で`ActorContext`を作り、カスタムHookから操作者を読みます。プレビューは同じ純粋な`submitExpense`の`inspect`を呼ぶだけで、Repositoryや再送処理を接続しません。

次は配布パッケージでも検証する実際の例です。ファイルを`study/extension.tsx`へ置き、隣の`expenses/`に前述の業務ファイルを置く構成です。

<!-- example:expense-preview-composition -->

`StudyApplication`が、既存サービスと追加部品を一つのProvider内に並べています。`ExpenseService`内部のContextは非公開なので、同じactorをpropsでも渡します。Providerの外から内部Contextを共有する特別なKoyuki APIは不要です。`useSubmissionPreview`はrender中に依存を読み、返した普通の関数を実行時に呼びます。

`approvalLimit`も通常のpropsで既存サービスと追加部品へ渡します。追加のグローバル変数やProviderの書き換えは不要です。この申請ルール自体は承認限度額を検査しません。限度額を使う承認ルールと、申請のプレビューを区別してください。

`preview`には取得済みのexpenseと検証済みrequestを渡します。認証済みactorはProviderから加えるため、操作入力に操作者を指定し直しません。`inspect`は業務関数を実行して結果とtraceを返します。任意のI/Oを抑止するDry Runや、後で保存できることの保証ではありません。

## 明示した操作だけを実行する

submission・approval・withdrawalの宣言を、登録とexecuteで共有します。保存や通知をrenderやReact Effectへ置きません。renderは構成をcommitし、executeがハンドラーを呼びます。

操作名はreceipt照合の安定した識別子にも使います。Repositoryは操作・操作者・限度額・要求内容を照合し、同じrequestIdに違う内容を混ぜた場合は拒否します。再送時には最新の経費状態ではなく、その要求で保存した応答を返します。

この例は操作者ごとのrootを使用します。共有Repositoryでも各rootのActorを混ぜず、finallyでunmountします。アンマウントは開始済みI/Oの終了待ちの代わりにはなりません。

## 保存と通知の境界を確かめる

[メモリadapterのソース](/sources/expense-repository.ts)は、CASと状態・receipt・outboxの同時更新を試す教材です。書込み前の失敗ではすべてを残さず、コミット後の応答不明はreceiptで解決します。通知が失敗しても保存した業務結果を保持し、その要求のoutboxだけを再配送します。

メモリadapterには永続性がありません。次の[保存・再送・通知](/learn/persistence)では同じ部品をローカルD1へ接続し、原子保存とプロセス再起動後の回復を検証します。受信側はevent.idで重複排除し、実運用には配送workerが必要です。

## 実行して変更する

リポジトリのルートで実行します。

```sh
npm run build
npx tsc -p examples/react-server-expenses
npx tsx --test tests/expense-authoring.test.ts
npm run test:docs:examples
```

[一通り実行するコード](/sources/expense-lesson.ts)は、二件を申請して一件を上長承認、もう一件を取り下げ、最初の申請を再送します。[検証コード](/sources/expense-verify.ts)は同じシナリオの結果を使い、四回だけ保存することや再送時の応答を確認します。配布物を別プロジェクトに入れた検査も同じソースを使います。

1. approvalLimitを1000へ変更し、1200の申請を上長が承認しても保存されないことを確認します。
2. 承認と取り下げを同じversionで並行実行し、一方だけが保存されることを確認します。
3. ActorIdを要求のidへ渡し、型検査が取り違えを拒否することを確認します。

この教材はAIによる実装・評価です。初見のReact経験者の評価や、多段承認・予算・実DBを含む経費システムの完成とは区別します。
