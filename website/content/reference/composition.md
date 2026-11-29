# Context / Hooks / JSX

## createContext<T>()

Tを供給するContextを作ります。Providerはvalueとchildrenを受け取ります。Contextの識別はオブジェクトで、業務の永続IDとは異なります。

## useContext(context)

現在のProviderに対応するTを返します。構成中以外はHooksRequireComponentEvaluation、ProviderがなければMissingContextProviderです。

## useResources(needs)

ResourceまたはResource表を、現在のProviderの下で操作のloadへ結びつけます。構成時はI/Oを始めず、実行要求ごとに取得を共有します。

## Fragmentと関数コンポーネント

Fragmentは複数の業務部品をまとめます。propsで設定を受け、カスタムHookは普通の関数として既存Hookを組み合わせます。

## JSX transform

jsxImportSourceはkoyuki。自動変換用入口はkoyuki/jsx-runtimeとkoyuki/jsx-dev-runtimeです。再描画とkeyによる状態保持を提供しません。

## h(component, props, ...children)

手動JSX変換の入口です。戻り値は未評価の業務構成で、コンポーネントの評価はProvider範囲の下で行います。DOM文字列タグを描画しません。Childrenの条件付き戻り値の拡張は未公開です。[版の対応表](/reference/catalog)で確認してください。

## 正確な宣言

以下は生成宣言の参照用抜粋です。単体の実行例ではありません。完成例はQuick Startと経費教材を参照してください。失敗・中断・保存の保証は[実行契約](/reference/contracts)へ。

<!-- api:signatures -->
