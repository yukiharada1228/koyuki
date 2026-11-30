# Result・ok・err

想定内の成功と失敗を値で表します。`koyuki/core`からimportでき、業務関数の単体実行にReactやApplicationの構築は必要ありません。

## 引数と戻り値

`Result<A, E>`は`{ ok: true; value: A }`と`{ ok: false; error: E }`のUnionです。`ok(value)`は成功値からAを推論し、`Result<A, never>`を返します。`err(error)`は業務エラーからEを推論し、`Result<never, E>`を返します。エラーは文字列に限定されず、タグ付きUnionや位置情報のある値も使えます。

`if (result.ok)`で絞り込んでからvalue/errorを読みます。検証済みIDや業務状態の定義は業務モデルが所有します。okで包むだけでは内容の検証・deep freeze・保存は行いません。

## 使用例

外部からのunknownを検証し、成功したときだけnumberとして扱います。これは金額一つの検証で、HTTP要求全体の検証ではありません。

<!-- example:result-reference -->

## 業務失敗と例外

Result自体は関数を実行せず、失敗の伝播も行いません。[Workflow](/reference/workflow)が成功値の受け渡しとerrでの停止を担います。業務上の拒否をerrで返すことと、予期しないthrowは別です。Workflowはthrowを勝手に業務Resultへ変換しません。

外部境界の例外を明示的に変換するときは、同期の[fromThrowable](/reference/result/fromThrowable)、非同期の[fromPromise](/reference/result/fromPromise)を使います。任意の例外をすべて同じ業務エラーにする必要はありません。

## 正確な宣言

<!-- api:signatures -->
