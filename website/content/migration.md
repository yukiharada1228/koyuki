# 移行と保証の範囲

## 公開版と作業ツリー

公開版はkoyuki@0.1.0-alpha.8です。条件付きコンポーネント等の今回の追加は未公開です。npmの版番号・タグをこの作業では変更しません。

## alpha.7からalpha.8

koyuki/experimentalからkoyukiへimportを移します。自動JSXのjsxImportSourceはkoyukiです。業務データの移行はSDKの更新と別の作業です。

## 経費DBの移行

既存の状態・receipt・イベント・inboxを壊さない停止移行が必要です。作業前にバックアップを復元して検証します。新形式の業務確定後に古いバックアップへ安易に戻してはいけません。

[停止移行手順](https://github.com/yukiharada1228/koyuki/blob/main/docs/expense-upgrade-runbook.md)

## 保証しないこと

Reactの再描画・DOM互換、業務仕様の自動推測、任意の関数の純粋性、全DBでの原子性、外部通知のexactly-onceを保証しません。実装テストと人間の学習しやすさ評価は区別します。

## 設計・検証の記録

過去の設計判断と講演照合は利用者向けガイドとは分け、[調査記録](https://github.com/yukiharada1228/koyuki/tree/main/docs)へ保持します。
