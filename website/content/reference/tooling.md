# Schema・構成図・テスト

## schemaParser

`schemaParser(schema)`はStandard Schema対応の入力検証をResultへ接続します。戻り値とSchemaValidationErrorは下記宣言を参照。外部入力からブランド型へ変換する入口に使えます。IDの意味や業務の認可をSDKが決めるものではありません。

## describeFlow・flowMermaid

`describeFlow(target, trace?)`は宣言済みの処理からFlowGraphを作り、`flowMermaid`はそのMermaid表現を返します。FlowNode・FlowEdgeは構成と選択の情報です。任意のTypeScript関数の内部を解析して完全な業務図を推測しません。traceなしの構造と、実際に選ばれた経路を分けます。

## koyuki/testing

`exploreModel(definition)`は独立に与えた有限モデルのinitial・key・events・step・check・invariantとlimitsで探索します。戻りはpassed/limited/counterexample/defectです。limitedは全件検証成功ではありません。`check`には実装と期待値を比較する独立の判定を与えます。業務実装自身から期待値を作って正しさを証明しないでください。

`sampleModel`・`sampleModelAsync`はseed等を固定した列生成による試用です。SequenceModel/AsyncSequenceModel/SequenceSamplingは生成・実行の入力型です。有限探索もサンプリングも任意業務の形式証明ではありません。このサブパスはテスト用途で、通常の業務bundleへ入れる必要はありません。

## 完成例と正確な宣言

`npm run test:model-template`・`npm run test:declarations`・`npm run test:schema:package`が対応する例と拒否ケースを検証します。以下は生成宣言の参照用抜粋です。

<!-- api:signatures -->
