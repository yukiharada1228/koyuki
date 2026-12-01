# createServerRoot

**公開alpha.12で利用できます。** 操作を受け付けるReact rootを作ります。`strictMode`はReactのStrictMode検証、`onError(error)`はReactとコールバック版renderの登録エラーの報告先です。rootごとに構成と状態を所有し、終了時に明示的にunmountします。プロセスのメモリ状態をDBの永続状態とは扱いません。

## 引数と戻り値

`options`は省略可能な`ServerRootOptions`です。`strictMode`は省略時falseで、trueならStrictModeを有効にします。`onError`は任意の`(error: unknown) => void`です。返り値は次の宣言にあるrootオブジェクトです。

`execute`の入力は操作宣言のInputから推論し、戻り値は`Promise<Awaited<Output>>`です。`renderAsync`と`unmountAsync`は`Promise<void>`を返します。`listOperations`は`readonly string[]`を返します。

## メソッド

### renderAsync(children)とunmountAsync()

Reactのcommitを待つPromiseを返します。`renderAsync`は未捕捉のrenderエラーで拒否されます。commitはpassive Effectや外部非同期処理の完了を意味しません。unmountは新規呼び出しを拒否してReactへ削除を依頼します。進行中の業務操作のキャンセル・完了待ちは別途必要です。

commit後に現在有効な操作の名前も検査します。同名の操作が二つあれば、`renderAsync`がDuplicate operationのErrorで拒否されます。同じ宣言を二回登録する場合も対象です。Activityで隠れている操作は受付中として数えません。登録検査は業務ハンドラーを呼びません。

この拒否はReactのcommitを巻き戻しません。不正な構成ではexecute/listOperationsも拒否し、正しい木をrenderAsyncで再登録するかunmountAsyncで終了します。明示的なrenderの後にReact stateで構成が変わる可能性があるため、execute/listOperationsもその時点の登録を検査します。登録検査の成功だけで、利用者がrenderやEffectへ直接書いたI/Oを安全にできるわけではありません。

### execute(operation, input)

現在commit済みのハンドラーを一度呼び、戻り値をawaitして返します。業務Resultを自動生成したり、保存を自動で追加したりしません。ハンドラーのReact state更新のcommit完了も待ちません。未知の操作、別宣言、重複名、終了したrootはエラーです。

実行開始後にProviderやハンドラーを更新しても、開始済みの呼び出しは元のハンドラーと、そのクロージャに捕捉された操作者を使い続けます。更新のcommit後に始めた呼び出しは新しいハンドラーを使います。ただし、ハンドラーが外側の可変オブジェクトや共有の「現在の操作者」を読む場合、その値を固定する保証はありません。この性質を、共有Providerの書換えと要求の関連付けに使わないでください。

文字列名をexecuteへ渡す呼び方は型検査で拒否し、JavaScriptから渡した場合もハンドラーを呼ぶ前にTypeErrorで拒否します。通常の業務コードは同じ宣言オブジェクトを使います。

ハンドラーが返す業務Resultは通常の戻り値です。ハンドラーのthrowやPromiseの拒否はexecuteの拒否になり、React用のonErrorへ自動では送りません。呼び出し側でawaitとcatchを使い、業務失敗と予期しない例外を区別します。

### executeByName(name, input)

外部の文字列名を扱う低水準の入口です。入力は`unknown`、戻り値は`Promise<unknown>`で、宣言との型接続は保証しません。同じ登録・終了・重複名の検査と同じハンドラーを使い、別の実行器を選ぶAPIではありません。

HTTP等では外部の名前をそのまま転送するより、許可した名前から操作宣言を選び、入力を検証してexecuteへ渡す構成を優先します。executeByName自体は入力検証・認証・認可を追加しません。名前は再起動後も安定した文字列のままで、Symbolや自動採番に変換しません。

### listOperations()・render()・unmount()

一覧は現在受付中の安定名を返します。重複名があれば失敗します。callback版のrender/unmountは更新を予約し、commitを通知します。renderでの重複登録はonErrorへ報告し、成功用のonCommitは呼びません。renderAsyncでの登録エラーはPromiseの拒否として扱います。新しいコードでは非同期版で完了とエラーを扱います。

## 使用例と要求の寿命

Context・登録・実行・finallyでの終了をまとめた[実行できる例](/reference/react-server#実行できる例)を参照してください。rootの共有はActorの共有を意味するため、要求ごとに共有Actorを上書きしないでください。

## 正確な宣言

<!-- api:signatures -->
