# 二段階承認で新しい書き方を試す

追記：以下はalpha.7後の実装時の記録。この実装はalpha.8として公開済み。[公開記録](releases/0.1.0-alpha.8.md)。

2026-11-29。alpha.7後の未公開の作業ツリー。今回の対象は二段階承認の実装と開発体験の評価であり、alpha.8の公開・push・本番デプロイではない。

## 業務の約束

金額の単位は円。Workerのデモ設定は10万円**以上**を二段階承認とし、認証済みユーザーID `finance`を経理担当者にする。IDは権限の自動推定ではなく、信頼された部署設定とJWTのsubの照合に使う。本文からActorや承認方針を指定できない。

| 現在の状態 | 操作・操作者 | 次の状態 |
| --- | --- | --- |
| draft / returned | submit・本人 | submitted。現在の部署設定から承認ルートを保存 |
| submitted・一段階ルート | approve・指定上長 | approved |
| submitted・二段階ルート | approve・指定上長 | manager-approved。上長の実績と経理担当者を必須で保存 |
| manager-approved | finance-approve・指定経理 | approved。最終承認者と上長の実績を保存 |
| submitted / manager-approved | return・指定上長 | returned。理由必須 |
| 上記以外 | 同じ操作 | 拒否、保存なし |

本人の上長承認、本人や上長による経理承認、指定外の経理承認、上長より先の経理承認を拒否する。高額の二段階ルートで経理担当者が本人や上長と同じ設定も拒否する。経理からの差し戻しは今回の仕様には加えていない。

申請後の設定変更で承認を省略できないように、承認処理は現在のContextではなく**申請時に保存したルート**を使う。差し戻し後に改めて申請する場合は、その時点の方針で選び直す。保存は各操作ごとのCASであり、二段階全体を一つの長時間DBトランザクションへ閉じ込めない。

## コードの配置

- [domain.ts](../examples/expenses-workers/domain.ts)：状態Union、検証付きID、方針、純粋な検証・遷移。`submitExpense.run({ loaded, policy })`をApplicationなしで呼べる。
- [application.tsx](../examples/expenses-workers/application.tsx)：部署方針をpropsからProviderへ渡す。Resourceは取得方法を宣言し、保存・再送は共通のカスタムHookにまとめる。
- [worker.ts](../examples/expenses-workers/worker.ts)：信頼されたデモ設定・認証・HTTPから操作の選択。
- [repository.ts](../examples/expenses-workers/repository.ts)：既存のreceipt INSERTとtriggerによるCAS・状態・outboxの原子的保存。保存方式は変更していない。

```tsx
export const financeApproval = defineOperation('expense.finance-approve.v1', operation => ({
  ...useExpenseChange(operation),
  execute: financeApproveExpense,
}));
```

申請だけは方針も必要なので、`useResources({ loaded: currentExpense, policy: configuredPolicy })`と明示する。上長承認・経理承認・差し戻しは同じ取得と保存・再送Hookを使える。取得情報や業務の順序を関数本体から推測させていない。

部署別の再利用は、公開APIだけの[試用コード](../scripts/fixtures/expense-dual-approval.tsx)で実施する。

```tsx
function DepartmentExpenses({ repository, policy }: {
  repository: ExpenseRepository;
  policy: ApprovalPolicy;
}) {
  return <Expenses.Provider value={repository}>
    <ExpenseBusiness policy={policy} />
  </Expenses.Provider>;
}
```

部署ごとにこの部品をApplicationTemplateへ構成し、リクエストごとのActorはscopeのProviderで供給する。同じ業務関数・操作宣言・Hookのまま、部署のpropsだけを変える。一つのApplication内に同じOperationを二重登録できる機能ではない。部署の選択と認証はホストが行い、入力本文の部署指定を無条件には信頼しない。

## 試して見つかったAPIの問題と修正

操作ごとのエラー型を正確にした結果、HTTPの条件分岐で選んだ`approval | sendBack | submission | financeApproval`を`executeDetailed`へ渡すと、以前は一候補のエラー型へ推論が偏り、有効な接続を拒否した。

実行APIを、宣言オブジェクト全体から入力と詳細結果を得る型へ変更した。候補ごとの成功・失敗・詳細レポートはUnionのまま保つ。入力は非分配の反変推論を使い、**すべての候補が受け取れるものだけ**を許す。たとえば`{ left: string }`用と`{ right: number }`用から実行時に選ぶ場合、両方のフィールドが必要になる。別々の入力を持つ候補と入力が相関する場合は、呼出し側で分岐して絞り込む。

[回帰試験](../src/authoring-selected-operation.test.tsx)で通常結果・詳細結果・capture・signal・エラーの厳密な型と実行、不正入力の拒否を検証する。TS6/7の配布物でも異なるエラーの候補を選ぶ型、生成宣言consumer、入力の負例を検査する。`any`や型アサーションで接続を隠していない。ランタイムの保存・中断・配送経路は変えていない。

## AI試用での書き心地

- 新しい経理操作は、純粋なWorkflow、一つの操作宣言、JSX登録、HTTPの選択肢を加える形だった。保存・receipt・outboxを操作ごとに書き直していない。
- フレームワークの型引数指定や、Effect固有の型・Hook・Fiberは利用コードに不要だった。
- 業務側の入力・状態・Repositoryの型注釈は残る。外部のIDや設定はValibotで検証している。
- 方針はprops/Providerに置き、申請時にルートを保存する必要があった。Contextだけで進行中の業務状態を表すのは不十分だった。
- 操作選択の型推論の問題は業務の型を広げず、実行API側で修正した。今後も候補の入力が違う場合の明示的な分岐は必要である。

これは保守者側のAIによる実装・追加・変更の評価であり、人間の独立したReact経験者の評価ではない。

## 保存形式・識別子の破壊的変更

`submitted.route`と`approved.approval`が必須になり、`manager-approved`状態を追加した。通知受信は同じstrictなExpenseSchemaを使い、状態を追加するたびにスキーマの配列番号を複製しない形へ直した。

旧データと同じ意味の再送・イベントだと扱わないため、変更した申請・上長承認・差し戻しは`expense.submit.v2` / `expense.approve.v2` / `expense.return.v2`、イベントは`expense.changed.v2`にした。新規の経理承認は`expense.finance-approve.v1`。HTTPパスは維持するが、高額の`/approve`は最終承認ではなく中間状態を返す。

検証は新しい一時D1で行う。**旧D1の保存済み状態・receipt・outbox・通知inboxを自動移行する実装は今回含めない。** 旧イベントのpayloadを同じIDのまま書き換えると、通知受信側の重複排除における内容不一致になる。既存環境へ適用する場合は、旧版の処理・再送窓口とv1配送の維持・drain、状態の意味を保つデータ移行、切替手順が必要。高額だったという理由だけで既存申請へ経理承認を遡及追加しない。元のローカルデータを削除・変更していない。

## 検証の再現

```sh
npm run check
npm test
npm run test:expenses:workers
npm run test:effect:package
npm run test:authoring:quickstart
```

Workers検査は配布tarballの公開importだけを使う別プロジェクトで行う。TS6/7・ID混同拒否・状態の必須項目・宣言生成とconsumer・部署別propsとProvider・純粋関数単独実行・閾値の直前と一致・設定変更後の継続・自己承認拒否・再送・差し戻し後の再申請を検査する。D1では中間状態とv2通知、経理承認後の再起動・receipt回復、経理承認と上長差し戻しのCAS競合を加え、従来の13群と合わせ15群を同じ期待値で検査する。

クラウドへのデプロイ・実組織の権限設定・既存DBのアップグレードは未実施。alpha.8の版更新・CI・公開は、この評価結果とデータ移行方針を確認した後の別段階とする。

## 今回の結果

- 型検査・全1,395テストが成功。新規の操作選択2件は、候補の成功・エラー・詳細・captureの型と不正入力の拒否を含む。
- Effect配布物の44契約、中断・Scope・trace/capture・実行通知とブラウザ向けVMが成功。
- Quick Startの配布物はTS6/7、自動JSXの本番・開発変換、生成JS実行、型とドメイン変更の負例が成功。
- 最新のWorkersサンプルはTS6/7、生成宣言consumer、部署別方針のAI試用、D1の15群、二WorkerのCLI検証が成功。同じID/requestIdを別Repositoryへ同時に送る追加試験も、インストール済みconsumerでTS6検査と実行が成功。
- 配布物の依存境界・Node型なしconsumer、ブラウザbundleのVM実行、実装棚卸しとdiff検査が成功。実ブラウザ・クラウドD1での本番動作確認とは区別する。

ログ・差分・試用fixtureの保存先は`artifacts/expense-dual-approval-latest.txt`。変更は未コミット・未公開で、既存の未追跡デモ出力10件は変更していない。

移行方針と旧receipt・イベントを保持する切替の要件は[alpha.8移行準備](migration-alpha.8.md)へ整理した。新規DBの試用と既存DBの更新を区別し、未実装の回復経路を完成済みとは扱わない。
