# Koyuki

本物のReactで業務サービスを組み立てる、TypeScriptの業務フレームワークです。
Reactがコンポーネント・Context・Hooks・再レンダーを担当し、Koyukiが画面の代わりに業務操作の受付を登録・更新・解除します。検証・状態遷移・取得・保存・再送は、独立した業務関数とEffectの実行基盤へ接続します。

**安定版は`koyuki@1.0.0`（latest）、RCは`koyuki@rc`、alphaは`koyuki@alpha`で区別します。** 内部captureと再送の改善は0.1.0-alpha.11以降に含まれます。HooksとJSXはReactから利用します。公開版の番号は`npm view koyuki dist-tags`、checkoutの番号は`package.json`で確認できます。

[1.0.0の契約・対応環境・移行案内](https://github.com/yukiharada1228/koyuki/blob/main/docs/release-1.0.0.md)を確認してください。対応環境と永続化adapterの責任範囲を明示しています。

## 最初のサービスを動かす

Node.js 26以上で、新しいディレクトリから始めます。Reactはpeer dependencyとして明示的にインストールします。

```sh
mkdir my-koyuki
cd my-koyuki
npm init -y
npm pkg set type=module
npm install koyuki@1.0.0 react@19.3.1
npm install -D typescript@7.0.2 tsx@4.23.15 @types/react@19.3.0
```

次の設定を`tsconfig.json`に保存し、下の「Reactが業務操作を構成する」のコードを`app.tsx`へ保存します。

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "strict": true,
    "jsx": "react-jsx",
    "types": [],
    "noEmit": true
  },
  "include": ["app.tsx"]
}
```

```sh
npx tsc --noEmit
npx tsx app.tsx
```

この例は公開alpha版で実行できます。保存・再送は、後述の予約サービスで学べます。

### SDKを変更する開発者向け

以下はソースをcheckoutして、未公開の候補パッケージを試す手順です。

Node.js 26以上で、リポジトリをcheckoutして実行します。

```sh
git clone https://github.com/yukiharada1228/koyuki.git
cd koyuki
npm ci
npm run prepare:react:bookings -- ../my-react-bookings
cd ../my-react-bookings
npm install
npm run check
npm test
npm start
```

生成先は上書きしません。開発版のtarballを独立プロジェクトへインストールし、Reactの二重ロードを避けます。初回の取消、再送、SQLiteの保存とreceipt、outboxを確認できます。

画面から試す場合は、生成したプロジェクトで`npm run demo`を実行し、http://127.0.0.1:4178 を開きます。予約の作成・検索・キャンセルと、実行ログ・再送を確認できるReactアプリです。

[予約取消のQuick Start](https://github.com/yukiharada1228/koyuki/blob/832f7ae2c910296694fd87ddf33fb00f7d617ca7/examples/react-server-bookings/README.md)には、認証adapterを注入するHTTPサーバーと、並行要求・rollback・commit後の応答喪失・再起動・通知失敗の検証もあります。

[経費の申請・承認・取り下げ](https://github.com/yukiharada1228/koyuki/blob/832f7ae2c910296694fd87ddf33fb00f7d617ca7/examples/react-server-expenses/README.md)では、純粋な業務関数を同じReact部品・カスタムHookで組み立てます。ValibotでIDを検証し、メモリ/ローカルD1のadapterで再送・競合・通知を試す教材です。本番運用の保証とは区別しています。

`npm run test:workers`で公開importのWorkers専用型とローカルworkerdを検証します。Node互換を両方無効にする設定が必要です。[Workersの設定・検証範囲と制約](https://github.com/yukiharada1228/koyuki/blob/832f7ae2c910296694fd87ddf33fb00f7d617ca7/website/content/reference/workers.md)で、Node互換v2を残す場合の制約も説明しています。

## Reactが業務操作を構成する

```tsx
import { workflow, ok, err } from 'koyuki/core';
import { createServerRoot, defineServerOperation } from 'koyuki/react-server';

// ReactやDBなしでも呼べる、純粋な業務ルール。
const submit = workflow('validate-amount', (input: { amount: number; actor: string }) =>
  Number.isSafeInteger(input.amount) && input.amount > 0
    ? ok(input)
    : err('InvalidAmount' as const),
).then('submit', input => ok({ ...input, kind: 'submitted' as const }));
type Input = Omit<Parameters<typeof submit.run>[0], 'actor'>;
const submission = defineServerOperation<Input, ReturnType<typeof submit.run>>('expense.submit.v1');

function ExpenseService({ actor }: { actor: string }) {
  return <submission.Component onExecute={input => submit.run({ ...input, actor })} />;
}

export async function submitForActor(actor: string, amount: number) {
  const app = createServerRoot();
  try {
    await app.renderAsync(<ExpenseService actor={actor} />);
    return await app.execute(submission, { amount });
  } finally {
    await app.unmountAsync();
  }
}

console.log(await submitForActor('employee-1', 1200));
```

正の整数なら申請済みの値、負数ならInvalidAmountを返します。操作名は一度だけ宣言し、JSXとexecuteで同じオブジェクトを共有します。これは入力済みの業務データを計算する例で、認証・保存・再送は行いません。actorは実際のアプリケーションでは認証境界で取得し、利用者の入力をそのまま信用しません。

Context・カスタムHookへ広げる書き方は[Reactの教材](https://github.com/yukiharada1228/koyuki/blob/832f7ae2c910296694fd87ddf33fb00f7d617ca7/website/content/learn/react.md)、保存・再送を伴う構成は[経費の実装](https://github.com/yukiharada1228/koyuki/blob/832f7ae2c910296694fd87ddf33fb00f7d617ca7/examples/react-server-expenses/README.md)で確認できます。

`setState`の更新、keyによる同一性、Context、Effectのsetup/cleanup、StrictMode、SuspenseはReact本体へ委譲します。React stateはプロセス内の状態であり、業務の永続状態や並行更新の整合性はRepositoryとDBが所有します。executeのawaitはハンドラーのReact state更新のcommit完了までは待ちません。

JSXは`jsx: "react-jsx"`、`jsxImportSource: "react"`です。renderは操作を登録し、executeが現在commit済みのハンドラーを呼びます。レンダー中に承認・保存を実行しません。通常のHTML SSRやReact Server Componentsとは異なる、画面のないライブrootです。

executeは上のように宣言オブジェクトを受け取ります。外部名を扱う低水準のexecuteByNameはunknown入力・結果の検証が必要な別の入口で、通常の業務コードでは使いません。HTTPからは、許可した宣言を選んで検証済み入力を渡す[予約サーバー](https://github.com/yukiharada1228/koyuki/blob/832f7ae2c910296694fd87ddf33fb00f7d617ca7/examples/react-server-bookings/http.ts)の構成を参考にできます。

[実行モデルと寿命](https://github.com/yukiharada1228/koyuki/blob/832f7ae2c910296694fd87ddf33fb00f7d617ca7/docs/react-server-renderer.md)

## 業務の核と実行

状態のUnion、純粋な検証・遷移関数、Result、WorkflowはReactから独立しています。`koyuki`の`workflow`・`defineAction`・`process`・`withReplay`等をReactのハンドラーから使えます。Effectが失敗停止と実行記録を担当し、DB adapterがCAS・状態とreceiptとoutboxの原子保存を担当します。

インポートは責務で分けます。

```ts
import { ok, err, workflow } from 'koyuki/core'; // Domain
import { defineAction, process, withReplay } from 'koyuki'; // Application
import { createServerRoot } from 'koyuki/react-server'; // Reactによる構成
```

`koyuki/core`と`koyuki`はReactランタイムを読み込みません。Reactの操作APIは`koyuki/react-server`から利用します。サンプルでは`ports.ts`が保存・再送の契約を定め、`cancellation.ts`がユースケースを構築し、`repository.ts`がSQLiteで実装します。`app.tsx`はProvider・Hooksと操作の登録を担当します。ユースケースはReact rootなしでも実行できます。

`.through()`は同期Workflowの合成、`.effect()`はPromise<Result>を返す関数や詳細実行を持つ宣言の接続です。同期Workflowを直接つなぐ場合はthroughを使います。関数の副作用の有無まで型で保証するAPIではありません。

ReactのEffectが再実行されても、業務操作を重複実行しないよう操作の開始はハンドラーへ置きます。永続再送や通知の重複排除はReact stateで代用しません。

## 開発と検証

```sh
npm run check
npm test
npm run test:react:server
npm run test:react:bookings
npm run test:react:quick-start
npm run check:package
npm run docs:check
npm run test:docs:examples
```

本体は[packages/koyuki](https://github.com/yukiharada1228/koyuki/blob/832f7ae2c910296694fd87ddf33fb00f7d617ca7/packages/koyuki/README.md)、試験と検証用fixtureは`tests/`、独立アプリは`examples/`、利用者向けサイトは[website](https://github.com/yukiharada1228/koyuki/blob/832f7ae2c910296694fd87ddf33fb00f7d617ca7/website/README.md)です。`npm run docs:dev`で教材とReferenceを開けます。[開発手順](https://github.com/yukiharada1228/koyuki/blob/832f7ae2c910296694fd87ddf33fb00f7d617ca7/CONTRIBUTING.md)

react-reconcilerは不安定なAPIのため、対応版を固定して検証します。DOM固有のAPI、永続的なReact state、自動DB移行、外部通知のexactly-onceは提供しません。

MIT License。ドキュメントの構成・学習導線はreact.devを参考にしています。React公式との提携を意味しません。
