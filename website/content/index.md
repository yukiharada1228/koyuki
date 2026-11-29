# Koyuki

業務ロジックを、部品から組み立てる。

ReactのようにJSX・props・Context・Hooksで構成し、業務ルールは純粋なTypeScript関数で書く。取得・計算・保存の実行はEffectへ任せます。

[Learn Koyuki](/learn) · [API Reference](/reference)

## 業務の状態を型にする

申請中・承認済み・取り下げ済み。それぞれの状態に必要な情報を、型と関数で表します。

## 慣れた部品で組み立てる

独立した業務関数とRepositoryをContext・カスタムHookで接続します。JSXは業務の構成を宣言し、評価だけでは保存しません。

## 実行の境界を明確にする

明示的な操作で実行します。保存の原子性、再送の識別、通知の重複排除は、実際のストレージの契約と一緒に設計します。

[Quick Startを読む](/learn)
