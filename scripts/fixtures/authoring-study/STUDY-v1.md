# 独立AI試用記録

これは独立したAI試用であり、人間の評価ではない。Koyukiの実装や保守者の解答・試験を読まず、固定課題をこの隔離ディレクトリで実施した。React経験者としての視点で、JSX、props、Context、Hookの既知の構成パターンから着手した。

## 実施内容

- domain.ts: 既存状態のSchemaをActiveExpenseSchemaへ切り出し、withdrawnを追加。snapshotは既存状態全体をstructuredCloneする。本人認可→状態→理由の順に確認し、理由はtrim。versionは実際の状態から増加し、最大安全整数では拒否。CAS用expectedVersionは入力から保持。
- application.tsx: withdrawalはuseExpenseChangeを再利用。expenseOperationsへwithdrawを一度追加し、既存のHTTP選択とJSX登録へ反映。
- verify.tsx: メモリRepositoryを実装し、公開createExpenseApp/execute/executeDetailedで検証。実DB・receipt fingerprint・outboxの契約を証明するものではない。

## 観察と書き心地

Reactで慣れたProviderの木とカスタムHookがそのまま依存注入の読み方になり、別Actor・別Repositoryの並行実行はApplicationを二つ作るだけで構成できた。要求ごとの可変グローバルは不要だった。方針propsの検証・route保存はstarterに既に実装されており、追加の業務接続は不要。変更後にmanager-onlyのApplicationから承認してもfinanceゲートが残ることを実行で確かめた。

操作追加は既存sendBackの構造を参考に、公開workflowとdefineOperation、共通Hook、登録表をつないだ。追加した手書き接続はdomain関数のimport、defineOperationのexecute、表のentryの3箇所。保存・event・replayの設定を新規に複写せず済み、動作でも一回保存・一イベント・再送のreceipt回復を確認できた。

迷った点はwithdrawnに過去状態をどう型付けするか。再帰したExpense全体をsnapshotに許可する必要はなく、既存variantのoptionsを再利用した。snapshotのフィールド名は指定がないためsnapshotを選んだ。取り下げ理由の必須性も明示されていないが、既存returnと同様に空白だけならReasonRequiredとした。理由を省略した取り下げを許可する仕様なら、この点は調整が必要。

追加の業務型注釈はwithdrawExpenseのResult<Change<Extract<Expense, { kind: 'withdrawn' }>>, 'InvalidState' | 'ReasonRequired'>。starterに合わせて明示し、失敗Unionと終端状態を読みやすくした。追加のany・不整合を隠す型アサーションはない。starterにあるentryの複雑なBusinessOperation制約は書き直さず利用したため、それをゼロから書く容易さは今回評価していない。

ドキュメントの教材ページは変更コードの位置が `<!-- lesson:... -->` のまま空だった。掲載された実行コマンドもこの隔離プロジェクトには存在しないため、starterと公開.d.tsを頼りに独立verify.tsxを作った。実装を見ずに使えたが、検証Repositoryを作るにはReceipt/Executionの正確なUnionを読む必要があった。最初にreceipt.d.tsを想定して読もうとしたが存在せず、index.d.tsの公開exportからreplay.d.tsを発見した。

最初の型検査で業務差分は通った。検証コードではTS2367/TS2339が3件発生した。assertsによるrepository.state.kindのsubmittedへの絞り込みが、await execute後も残り、approved/manager-approvedと比較できないため。状態をcloneして返すread(): Expenseを加えて検証時の再読込を明示し、型アサーションは使わず解消。これはKoyuki固有の診断ではない。Koyukiの実行時例外や型推論の修正は今回発生しなかった。

## 参照資料・ヒント

読んだ資料:

- TASK.md、package.json、tsconfig.json
- starter domain.ts、application.tsx
- docs/learn/expenses-withdraw.md、expenses-scope.md、expenses-operation.md
- docs/reference/composition.md、operation.md
- npm配布物の公開宣言: dist/index.d.ts、application.d.ts、execution.d.ts、workflow.d.ts、replay.d.ts
- 公開宣言内の検索対象: business.d.ts、wiring.d.ts、authoring.d.ts（Receipt/Execution/execute/createApplicationの所在確認）

配布物のファイル一覧を確認したが、.jsの実装は開いていない。禁止された本体src/framework、保守者側の試験、既存patch、過去会話にはアクセスしていない。追加ヒントは受けていない。

## 検証

実行コマンド:

```sh
npm install
npx tsc
npx tsx verify.tsx
```

確認範囲: 49999/50000/50001のroute、後からの方針変更、managerのfinance承認拒否、finance承認成功、両取り下げ元状態、非本人拒否、4種類の禁止状態、理由trim/空白拒否、入力非破壊、snapshot全体一致とnested routeの独立性、version増加/overflow、操作表の同一性、別Providerの並行実行、保存・event・replay、詳細traceの存在。

型検査成功、実行成功。出力: `PASS: threshold routes, persisted finance gate, withdrawal rules/snapshot, shared table, concurrent Provider scopes, events, replay`。
