通常Hookによる経費・休暇の簡素化と比較試験は[authoring試作](expense-authoring-pilot.md)を参照。以下の公開済みalpha.8の記録と区別する。

今回の整理・条件付きJSX・操作一覧の共有については[React経験の改善記録](react-experience-reorganization.md)と[利用者向けサイト](../website/README.md)を参照。以下のalpha.8公開時の記録と区別する。

# React経験者向けの業務の組み立て方を整理する

追記：以下はalpha.7後の実装時の記録。この実装はalpha.8として公開済み。[公開記録](releases/0.1.0-alpha.8.md)。

開発版の公開入口は`koyuki`へ統一した。`koyuki/experimental`は削除されているため、旧サブパスからのimportは`koyuki`へ変更する。`koyuki/testing`はテスト専用、`koyuki/jsx-runtime`と`koyuki/jsx-dev-runtime`はcompilerの自動JSX変換用である。過去の公開alpha.7と同じexport構成ではない。

統一前にauthoring内部のroot importを具体的な内部moduleへ変更し、barrelの循環を避けた。業務関数は引き続きDB・JSX・Applicationを構築せず呼び出せる。純粋な業務関数の型と保存adapterの契約を変更する移行ではない。

## 公開入口統一後の受入れ確認

| 目標 | 具体的な結果と根拠 |
| --- | --- |
| React経験者が慣れた構成で書く | root import、自動JSX、Fragment・props・Provider・Context・普通のカスタムHook。Quick Startを独立プロジェクトへインストールしてTS6/7で検証 |
| 余計な接続と再入力を減らす | useResourcesによる取得の合成、共有Hookからのsave/replay、定義からの安定操作名。新規4テストで型・実行の両方を検証 |
| 型と関数を業務の核にする | 経費・休暇・登録・予約のdomainはI/OとJSXから独立。ID、状態Union、失敗、合成、認可の負例を既存テストで検証 |
| 実行と保存の意味を保つ | Effectの配布物44契約、Scope・中断・trace・capture・通知、SQLiteの三業務、Workers/D1の13群 |
| 講演から引き継いだ設計を維持 | 入口統一後の総合検査も完走。型検査・全1,393テスト・講演記録9件・三業務配布物・仕様変更の負例対照が成功。字幕基準の84話題の分類は変更しない |

旧experimentalサブパスはパッケージのexportsから削除し、配布物で`ERR_PACKAGE_PATH_NOT_EXPORTED`になることを検査する。新しいroot importのJSX/Hooksが取得できることも同じconsumerで確認する。ソース内の利用例・fixture・pack検証の変換先もrootへ移行した。歴史的なリリース記録は当時のimportを残す。

実装棚卸しは変更後のhashへ再生成し、変更前のJSONを成果物へ保存する。この変更量をEffect移行による新たな削減量とは解釈しない。React互換の再描画や人間の独立評価を完了したとはしない。今回の受入れは、AIによる実装・追加・変更の試用と配布物検査に基づく。

2026-11-29。alpha.7公開後の**未公開の作業ツリー**での改善。以下の`useResources`と自動JSX変換はnpmのalpha.7には含まれない。開発tarballで検証する。

## 業務の核と組み立て

業務関数は普通のTypeScriptの関数にする。状態別に必要な値をUnionへ持たせ、検証成功後の状態を次の関数へ渡す。失敗はResultへ返し、Workflowが成功値を接続する。DB・HTTP・Hooksを純粋な関数へ持ち込まない。

アプリケーションはJSXで業務部品を並べ、propsとProviderで依存や方針を渡す。操作の定義では、Contextを取得する普通のカスタムHookを使う。

```tsx
import { defineOperation, useContext, useResources } from 'koyuki';

function useExpenseOperation({ name }: { readonly name: string }) {
  const repository = useContext(Expenses);
  const actor = useContext(Actors);
  return {
    load: useResources(currentExpense),
    save: (change: Change, request: Request, events: readonly EventEnvelope[]) =>
      repository.save(name, change, request, actor, events),
    replay: {
      lookup: (request: Request) => repository.lookup(name, request, actor),
      resolveAfter: (error: StorageError | RuleError) =>
        error === 'Conflict' || error === 'InvalidState' || error === 'StorageUnavailable',
    },
  };
}

export const approval = defineOperation('expense.approve.v2', operation => ({
  ...useExpenseOperation(operation),
  execute: approveExpense,
}));
```

完全な例は[経費](../examples/expenses-workers/application.tsx)、[予約](../examples/authoring-quickstart/app.tsx)、[休暇](../src/experiments/react-business/leave.tsx)、[会員登録](../src/experiments/react-business/registration.tsx)。

新しいOperationGroupやWriterクラスは不要。共通の保存・再送設定はカスタムHookを普通に呼んで再利用する。安定した操作名は`defineOperation`の一箇所で指定し、Hookの引数へ渡る。同じ名前を別々に再入力しない。これは表示ラベルだけではなく、receipt等に使う識別子なので、公開後に無条件に変名しない。

`useResources`は宣言済みのResourceのグラフを現在のProviderへ結びつけ、Operationの`load`へ渡せる値を返す。構成時にI/Oを実行しない。入力・成功値・エラー型を保ち、依存先の重複名や循環を構成時に拒否する。同じResourceは要求内だけで共有する。内部実装を型アサーションで利用者へ要求しない。

Resourceの定義は、別の操作でも同じ取得を使う場合に役立つ。単発の取得なら、既存の`load: input => repository.load(input)`でもよい。全てをResourceへ分ける必要はない。Hooksは構成時の依存取得であり、`useState`・`useEffect`・再描画の互換実装ではない。

## JSXの設定

```json
{
  "compilerOptions": {
    "jsx": "react-jsx",
    "jsxImportSource": "koyuki"
  }
}
```

これで`h`のimportとファイルごとの`@jsx h`は不要。`<>...</>`、props、Context.Provider、関数コンポーネントを使える。開発変換`react-jsxdev`も同じ評価契約を使う。コンポーネントはProvider配下で評価され、評価だけでは保存しない。実行は`app.execute(approval, input)`で明示する。

Reactの再描画・reconciliation・keyによる状態保持は実装しない。keyはJSX変換から受け取れるが、業務IDや操作の安定名の代わりにはならない。React本体・React型定義・Node型定義は要求しない。

## 今回防ぐ誤りと検証

- 同じContext取得の繰返しを、カスタムHook一回へまとめる。共有Hookとspread後も要求型と成功・失敗型を厳密比較する。
- 保存とreceipt lookupに別の操作名を書かず、定義した名前から供給する。
- 不一致のResource入力、保存値、イベントpayloadは型検査で拒否する。
- Resource取得の共有を要求間へ漏らさず、異なるProviderのActorを並行実行で分離する。
- 保存失敗では配送せず、通知失敗でも保存済みの業務結果を保つ。
- 自動JSXの本番・開発変換をTS6/7で型検査・宣言生成・JS生成し、生成したJSも実行する。

`src/authoring-resource-hook.test.tsx`は新しいHookの意味と拒否契約を検査する。Quick Startの配布物検証は公開importのみ。経費Workersの配布物検証は同じHookを実D1へ接続し、receipt・rollback・応答喪失・再送を既存と同じ期待値で検査する。テスト結果は別途追記する。

## 講演との対応

字幕を基準とした[84話題の対応表](lecture-conformance-current.md)を引き継ぐ。今回の設計は次の中核を維持する。

| 講演の考え方 | 実装・検証の入口 |
| --- | --- |
| 型で状態や検証済みの値を表す | 予約のBookingId/ActorId、会員登録の状態Union、各業務のdomain.ts |
| 独立した関数とResultを合成する | workflow、既存の認可→承認・申請・登録の関数 |
| 計算とI/Oを分ける | Resource/Repositoryと純粋なWorkflowの分離 |
| 接続と失敗停止の定型記述をframeworkへ委譲 | useResources→Operation→Effect、型付きemit/On |
| 遷移と途中状態を観測する | 内部trace、capture、実行中通知の既存契約 |

JSX・Hooks・Provider・永続receipt/outboxの具体的APIはKoyukiの追加設計であり、講演が指定した構文としない。任意の業務関数から必要情報やイベント配送先を推測するものでもない。保存・CAS・transactionの原子性は依然としてadapterとDBの契約である。

## 評価の範囲

これは保守者によるAIの実装・仕様変更試用であり、人間の独立したReact経験者による使いやすさ評価ではない。今回のAPI整理だけで「全業務で最も使いやすい」「講演の逐語的な全内容を完全実現」とは判定しない。字幕・資料の照合に基づく設計対応と、実際の業務の正しさを区別する。

## 実行済み検証

- `npm run check`：成功。
- `npm test`：1,393件成功、失敗・skipなし。
- Hook・宣言・共有保存・接続の関連24件：成功（新規4件を含む）。
- `npm run test:authoring:quickstart`：独立tarball、TS6.0.3/7.0.2、型検査・宣言生成、react-jsx/react-jsxdev、生成JS実行、Fragment/props/Provider・不正props拒否、ドメイン単独変更の対照まで成功。
- `npm run test:authoring:package`：三業務の独立tarball・SQLite・並行実行・永続再送・rollback・負例対照が成功。
- `npm run test:expenses:workers`：公開import、TS6/7、生成宣言consumer、ローカルworkerd/D1の13群と二WorkerのCLI検証が成功。
- `npm run check:package` / `test:portable`：配布依存境界・Node型なしconsumer・ブラウザ向けbundleのVM実行が成功。実ブラウザでのUI検査ではない。
- `npm run test:lecture-records`：9件成功。実保存字幕・PDFを指定したaudit/decks検査も成功。構造/hash検査を意味の完全性や直接音声確認と同一視しない。
- `git diff --check`：成功。

npm公開・push・本番デプロイは今回行っていない。先に公開したalpha.7の最後のドキュメントCI（46225786756）は全8項目成功したが、今回の未コミット変更のリモートCIではない。

講演対応の総合検査`check-lecture-conformance.mjs`も完走し、context 6 / design-choice 26 / experience 8 / supported 44という既存の分類を維持した。これは字幕基準の設計評価であり、意味の完全性の自動証明ではない。検証ログと差分の保存先は`artifacts/react-authoring-ergonomics-latest.txt`。元から存在した未追跡のデモ出力10件はhash一致で保持を確認した。
