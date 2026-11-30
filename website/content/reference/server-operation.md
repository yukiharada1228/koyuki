# ServerOperation

`ServerOperation({name, onExecute})`は文字列名で直接登録するコンポーネントです。`ServerOperationProps<Input, Output>`がそのprops、`ServerOperationDefinition<Input, Output>`が型付き宣言、`ServerRootOptions`がroot設定です。型付きの操作では`defineServerOperation`を優先します。

こちらも構成・更新時に同じ名前の規則とハンドラーが関数であることを確認します。不正な登録を業務Resultへ変換せず、Reactの構成エラーとして扱います。型付き宣言は宣言時、コンポーネントはrender時に検査するため、エラーが返る境界は異なります。引数の内容や認可を検証する機能ではありません。

## 引数と戻り値

propsは`ServerOperationProps<Input, Output>`です。`name: string`と`onExecute: (input: Input) => Output`を受け取り、登録用のReactElementを返します。Reactのcommitで操作が有効になり、削除やActivityによる非表示で受付対象から外れます。

## 使用する場面

型付き宣言を使える業務コードでは[defineServerOperation](/reference/react-server/defineServerOperation)を使ってください。このコンポーネントは動的な名前による登録が必要な場合の入口です。[executeByName](/reference/react-server/createServerRoot#executebyname-name-input)では入力・出力はunknownになります。HTTPの入力を検証せず渡してよいことを意味しません。

型付き宣言のComponentもこの登録機構を使います。別の実行器や保存機構を追加するAPIではありません。

## 動的な名前の登録

実行時に決まる名前をpropsで受け取る部品です。通常の業務コードには、[型付き宣言](/reference/react-server/defineServerOperation)を使ってください。

<!-- example:dynamic-operation-reference -->

`validateAmount`は[Resultの例](/reference/result#使用例)と同じ関数です。入力は`unknown`のまま検証し、正の整数なら成功値、不正なら`InvalidAmount`を返します。部品のrenderでは検証も保存も実行しません。

この部品を`root.renderAsync`で登録し、`root.executeByName(name, input)`で呼びます。名前による呼び出しの戻り値は`unknown`であり、ハンドラーの型へ自動では戻りません。呼び出し側で結果の形を検証してから使います。入力を検証するこの例だけでは、HTTPの認証・認可や外部名の許可リストは実装していません。

[別の検証ソース](/sources/dynamic-operation-reference-check.ts)では、同じ部品を登録し、成功・負の金額・文字列・null入力の戻り値を検査します。掲載部品の中へテスト用の処理を混ぜていません。

## エラーと注意点

不正なnameや関数でないonExecuteはrender時の構成エラーです。同名の登録はrootで拒否されます。登録名が型として一致しても、業務上の正当性や実行時入力は保証しません。

## 正確な宣言

<!-- api:signatures -->
