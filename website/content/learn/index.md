# Quick Start

普段のTypeScript関数を、JSXで組み立てる業務へ。

## インストール

```sh
npm install koyuki@0.1.0-alpha.8
```

公開済みalpha.8が基本です。作業ツリーの追加能力は各ページで「未公開」と区別します。

## 最初の業務

以下はサイトの検証用ソースから取り込む実行可能な例です。Repositoryはメモリ実装です。本番では保存・receipt・outboxの契約を追加します。

<!-- example:quickstart -->

## JSXの設定

```json
{"compilerOptions":{"strict":true,"jsx":"react-jsx","jsxImportSource":"koyuki"}}
```

React本体は不要です。業務処理の順序や必要な取得情報は宣言し、Koyukiに実行と失敗停止を任せます。

[状態と純粋関数へ](/learn/domain)

## 一つの業務を完成させる

[経費の段階的教材](/learn/expenses/state)では、状態・業務関数からJSX・Hooks、CAS、receipt/outbox、取り下げ追加まで進みます。メモリ教材と実DB検証の保証範囲を分けています。
