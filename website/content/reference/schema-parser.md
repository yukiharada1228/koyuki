# schemaParser

`koyuki`からimportし、Standard Schema V1の検証を業務のResultへ接続します。

## schemaParser(schema)

Standard Schema V1に対応したschemaを受け取り、unknownの入力を検証する関数を返します。戻り値は常に`Promise<Result<schemaの出力型, SchemaValidationError>>`です。同期schemaでもawaitし、同期WorkflowのruleへPromiseを渡しません。

成功時はschemaが変換した出力値を返します。issuesがあればkind: SchemaValidationFailedとissuesを持つerrを返します。schema自身がthrow/rejectした場合は想定外の例外としてrejectし、検証の失敗へ書き換えません。利用側に無検証の型アサーションを要求するAPIではありません。

この入口は形の検証です。操作者が認証済みか、更新してよい状態かといった判断は認証adapterや業務ルールへ置きます。Valibotなどの具体的なschemaライブラリは利用アプリの依存として選べます。


## 戻り値と使用例

<!-- example:schema-reference -->

`await parseAmount(value)`へ外部入力を渡します。この例は正の整数へ検証し、成功値はnumberになります。入力が文字列や不正な金額ならSchemaValidationFailedです。同期schemaでも結果はPromiseなので、[同期Workflow](/reference/workflow)へ直接つながず、非同期の取得境界でawaitします。

Valibotはこの利用例の依存であり、Koyukiが特定のschemaライブラリを強制する意味ではありません。業務上のBookingIdとActorIdの区別や保存データの検証は[予約サービス](/examples)を参照してください。

## 正確な宣言

<!-- api:signatures -->
