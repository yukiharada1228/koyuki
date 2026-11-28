# 保存処理を通常のHookで再利用する

経費の申請と承認は違う業務関数だが、同じRepositoryへChangeを保存する。
`src/experiments/react-business/expense.tsx`では、既存APIだけで保存を共通化する。

```tsx
export function useExpenseSave() {
  const expenses = useContext(ExpenseRepositoryContext);
  return (change: Change) => expenses.save(change);
}
export const submission = defineOperation('expense.submit.v1', {
  needs: expenseContext,
  execute: submitExpense,
  useSave: useExpenseSave,
});
export const approval = defineOperation('expense.approve.v1', {
  needs: expenseContext,
  execute: approveExpense,
  useSave: useExpenseSave,
});
```

`submitExpense`と`approveExpense`は独立したWorkflow。取得・Resultの失敗停止・保存の順序は共通ランタイムが扱う。申請には金額・領収書による経路計算の失敗もあり、承認と同じエラー集合に丸めない。推論された成功・失敗型は配布物から生成した宣言のconsumerでも確認する。

両操作を使うホストはJSXで登録する。既存の`Expenses`部品は承認のみを登録する互換の小さな例として維持した。

```tsx
const template = createApplicationTemplate(
  <ExpenseRepositoryContext.Provider value={repository}>
    <Fragment>
      <Operation operation={submission} />
      <Operation operation={approval} />
    </Fragment>
  </ExpenseRepositoryContext.Provider>
);
const employee = template.scope(children => (
  <ActorContext.Provider value={authenticatedEmployee}>{children}</ActorContext.Provider>
));
await employee.execute(submission, input);
```

上の構成には`h`、`Fragment`、`createApplicationTemplate`、`Operation`を`koyuki/experimental`から、Contextと操作をサンプルの`expense.tsx`からimportする。操作者は認証済みホスト情報を供給する。承認時は上長の実行スコープを作る。

## 操作を追加した際に残る記述

保存関数を二操作へ直接書けば、Repositoryを取得するHookと保存ラッパーが二組になる。今回の構成では共通Hookが一つ、`useSave: useExpenseSave`の参照が二つ。申請の追加には業務Workflow一つとOperation一つ、使用するツリーへのJSX登録一つが必要で、保存実装・新しいContext・新しいResource・呼出し用の型引数は追加しない。物理行数の削減や開発時間の改善を測った結果ではない。

取得情報や保存契約が異なる操作まで一律にまとめない。予算ポリシー付き承認も同じ保存Hookを呼ぶが、ポリシー取得と認可の順序はそのProcessに残す。予算付き精算のより大きな例では、既存の`boundary(action)`が保存・再送・イベントの共通設定を返している。単純な保存Hookへ置き換えると必要な契約が失われるため、その共通化は維持する。

## 保証と限界

- HookはProviderのスコープ内で呼び、そこで取得したRepositoryを閉じ込める。モジュール直下で呼んだり、返された保存関数を全要求で共有したりしない。
- `(change) => expenses.save(change)`はメソッドの`this`も保持する。`return expenses.save`への置換は一般には安全でない。
- 構成時は保存しない。業務失敗時は保存を呼ばず、保存失敗は操作のResultへ伝播する。
- Hook共有は楽観的ロック・transaction・冪等性を追加しない。Repositoryがその契約を実装する必要がある。SQLiteでの競合・原子的保存・再送検証は`docs/expense-budget-study.md`を参照する。
- `defineWriter`や`defineOperationGroup`は追加していない。保存宣言自身の識別・観測など、通常のHookでは満たせない要求が現れたら検討する。

## 検証

`src/authoring-shared-save.test.tsx`は申請→承認、異なるRepositoryの並行実行、構成時の保存禁止、メソッドreceiver、業務失敗と保存失敗を検査する。`npm run test:authoring:package`は別プロジェクトへ開発tarballをインストールし、公開importだけでTypeScript 6/7の型検査・宣言生成・宣言consumerを検証する。これはAIによる検証で、人間の初見の使いやすさ評価ではない。

2026-11-28の作業ツリーで、`npm run check`、関連16テスト（shared-save / process / capture）、`npm run test:authoring:package`が成功。配布物検証には登録5・休暇3・三業務4の計12実行テスト、再送・rollback・並行要求・認可欠落の負例検査を含む。全テスト・リモートCIの再実行とnpm再公開はしていない。
