# 公開alpha.8で経費申請の取り下げを追加する

2026-11-29。AIによる利用者側の仕様変更試用。人間の独立したReact経験者の使いやすさ評価ではない。SDKは変更せず、npm公開`koyuki@0.1.0-alpha.8`をインストールする別プロジェクトで検証する。

## 実装前に決めた業務仕様

| 入力状態 | 操作者 | 結果 |
| --- | --- | --- |
| submitted（両ルート） / manager-approved | 本人 | withdrawn、version+1 |
| 上記の状態 | 本人以外 | Forbidden、保存・配送なし |
| draft / returned / approved / withdrawn | 本人 | InvalidState、保存・配送なし |
| withdrawn | 上長承認 / 経理承認 / 差し戻し / 再申請 | 拒否 |

取り下げは終端状態とする。withdrawnは共通の経費情報とwithdrawnBy、withdrawalReason、previousを必須で持つ。previousはsubmittedまたはmanager-approvedの完全なスナップショットだけを許す。承認ルート、指定経理、実行済み上長承認、取り下げ前versionも残すため、フラグで上書きしない。previousはstructuredCloneで入力との参照共有を避ける。外部の保存値を読むときも、本人・共通項目・前後versionの整合をValibotで検証する。理由は任意で、既存Request.reasonをtrimして保存する。タイムスタンプは今回の仕様に追加しない。

新規操作名はexpense.withdraw.v1。イベントの型集合へwithdrawnを追加するためexpense.changed.v3とし、受信側も同時に変更する。既存操作の入力・既存状態での承認の意味は変えず、操作名を維持する。新しい隔離DBだけを使い、既存v2受信先・DB・receiptへの適用や移行は提供しない。SDKのalpha.8と業務プロトコルのv3は別の版である。

## 実装の配置と再現

```sh
npm run test:expenses:withdrawal:package
```

[実行スクリプト](../scripts/test-expense-withdrawal-package.mjs)は現在の経費サンプルを一時ディレクトリに配置し、[業務変更パッチ](../scripts/fixtures/expense-withdrawal/change.patch)だけを適用する。元サンプルを別名で丸ごと管理せず、Repository・SQL・認証・outbox・通知受信を再利用する。パッチを適用できない基底変更は失敗させ、黙って別のコードへ差し替えない。

manifestの依存はnpmの固定版で、作業ツリーのtarball・SDKソース・パスエイリアスを使わない。検証プロジェクトと結果は`artifacts/expense-withdrawal-latest.txt`から参照できる。新しいローカルD1だけを生成し、既存データへ接続しない。

```tsx
export const withdrawal = defineOperation('expense.withdraw.v1', operation => ({
  ...useExpenseChange(operation),
  execute: withdrawExpense,
}));

// 既存のExpenseBusiness内へ追加する
<Operation operation={withdrawal} />

// 信頼されたホストが認証済みActorとRepositoryを供給する
const app = createExpenseApp(repository, actor, policy);
await app.execute(withdrawal, validatedRequest);
```

純粋な業務関数は`withdrawExpense.run({expense, actor, request})`でApplicationなしに実行できる。

## フレームワークと業務側の保証

Koyukiは宣言オブジェクトによる接続、関数の型整合、Result失敗停止、内部ルールのtrace・capture・実行中通知、receipt照会と回復の実行順を提供する。本人判定、許可状態、previousに残す情報、操作・イベントの版は業務モデルが定義する。

IDはValibotで検証後にExpenseId/ActorIdへ変換し、混同を型検査で拒否する。HTTP本文にactorやidを追加して信頼する設計にはしない。CAS、expense/receipt/outboxの原子的保存、永続的な入力一致、受信側の重複排除はD1 Repository・SQL・通知境界が保証する。Effectを採用しているだけでDBの原子性が得られるわけではない。

一つのApplication内で異なる操作者・保存先を同時に扱う試験には、[shared-application.tsx](../scripts/fixtures/expense-withdrawal/shared-application.tsx)を使う。Providerの値を要求ごとに書き換えず、ホストが認証・部署選択を済ませたTrustedInvocationを渡し、固定されたRepository集合から選ぶ。信頼情報を公開HTTP本文から受け取るAPIではない。通常のHTTPでは既存のリクエスト単位Applicationを再利用し、別途この共有Applicationでも同じWorkflowを検査する。

## 開発体験の観察

- 業務ルール：新しいUnionの選択肢と3ルールのWorkflowを追加。既存の承認Workflowは状態検査が明示されていたため、取り下げ拒否のために書き換える必要がなかった。
- 接続：application.tsxのimport・操作宣言・JSX登録、worker.tsのimport・HTTP操作表・選択分岐は手書きで残る。保存・再送Hookはそのまま使え、安定した操作名を保存・照会で書き直す必要はない。
- I/O：Repository・receipt/outbox SQL・通知配送のコード追加は不要。ただしイベント型集合を拡張したため、通知側の版変更は明示的に必要だった。
- 型注釈：Loaded、Change<Withdrawn>、Ruleの失敗Unionを業務側で記述する。フレームワークの型引数やEffect固有の型は不要。保存アダプターはExpense全体を返す単相型なので、executeの成功値はWithdrawnだけではなくExpenseのままになる。推論の不具合とせず、契約の広さとして型試験へ固定する。
- Context/Hooks：固定Actorを閉じ込める既存Hookはリクエスト単位の構成には自然。一つのApplicationで異なるActorとRepositoryを扱う場合は、TrustedInvocationから取得・保存・照会を選ぶHookを別に書く必要があった。JSXのProviderを要求中に変更する機能は想定しない。
- 理解が必要な概念：useResourcesの入力/出力、保存済み結果と配送結果の分離、ReplayInputNotCloneableを含む結果、receiptに含めるfingerprint、要求境界で供給する信頼情報。

今回、有効な接続が型検査で拒否される問題や、完成を妨げるSDK不具合は発生しなかった。Resource→決定関数、Workflowの隣接関数、イベントpayload、操作入力、ID混同、取り下げ状態の必須項目について負例を置き、TS6/7で拒否を確認する。難解な型エラーを実際に経験したとの評価は行わない。

## 改善候補

1. 公開ガイドでリクエスト単位Application、template.scope、信頼された要求情報を持つ共有Applicationの選び方を示す。Actorの実行時注入を検討する根拠はあるが、この試用ではSDKの追加APIを先に作らない。
2. HTTP操作表・JSX登録・宣言の手書き箇所を利用者向けの構成例で減らせるか検討する。業務順序や認可を自動推測する仕組みにはしない。
3. 広いRepositoryの戻り型と、操作固有の成功型の関係をガイドへ説明する。型アサーションでWithdrawnへ狭めない。

## 検証と限界

公開alpha.8だけで実装を完成できた。SDK本体・既存サンプルの変更は不要だった。

| 今回実行した検査 | 結果 |
| --- | --- |
| npm run test:expenses:withdrawal:package | 8検証群成功 |
| 公開import・TS7.0.2/6.0.3 | 成功。入力・成功・エラー型の厳密比較、ID/Resource/Workflow/イベント/操作入力の負例を含む |
| 宣言生成・生成宣言consumer | TS6/7とも成功 |
| 業務関数単独実行 | 6状態構成×4操作者、履歴保持・入力不変、取り下げ後の拒否・不整合スキーマ拒否に成功 |
| 承認とのCAS競合 | 上長承認4回・経理承認4回、各1勝者のみ |
| 同時重複要求 | 6要求で更新・receipt・outbox各1回 |
| 保存・再送・通知 | receipt失敗の全体rollback、業務失敗時配送禁止、通知障害時成功保持、受信ACK喪失の重複排除、保存ACK喪失・照会不能後の再接続回復に成功 |
| 観測 | 3内部ルールのtrace、version/結果kindだけを選択するcapture、実行中通知に成功 |
| 同一Application並行要求 | 同じID/requestIdでも操作者・理由・二つのD1保存先を分離 |
| ブラウザ向けbundle | production/probe/通知受信とも成功。未解決import・SDK内部ソースへの依存なし |
| Workers専用型・workerd/D1 | DOM・Node型・Node互換・skipLibCheckを追加せず成功 |
| npm run check | 成功 |
| npm run test:expenses:workers | 基底サンプルのTS6/7・宣言consumer・15検証群・二Worker CLIに成功 |
| npm run test:expenses:upgrade | 既存棚卸し3件成功 |
| node --check / git diff --check | 成功 |

本体の全1,395テストとリモートCIは今回再実行していない。基底コミットd0e3063の全8ジョブ成功は以前の記録であり、今回の試用を含むCI成功とは扱わない。SDK本体・既存サンプルの実行コードを変更していないため、今回は新consumerと関連する既存Workers検査を実行した。

今回の有効な接続の型検査は初回から成功し、SDK不具合を回避する型アサーションやローカルSDKへの差し替えは不要だった。保存値の整合性とcaptureの業務値選択を追加した後も、consumer全体を再実行して確認した。ログのInjectedReceiptUnavailable/injected_receipt_failureは、期待する障害注入の証跡であり、未処理の試験失敗ではない。

これは保守者側AIが公開APIを使った評価であり、事前知識を持たない利用者の盲検試用ではない。実ブラウザ、クラウドD1、本番認証・外部通知、大規模DB、既存DBのv3移行、人間の利用者評価は今回の範囲外。npm公開・push・デプロイ・実DB操作は行わない。
