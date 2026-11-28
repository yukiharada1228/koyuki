# 既存ライブラリを利用する方針

> この本文は移行前の評価記録です。現在の未公開版は[Effect単一基盤](effect-unification.md)へ移行しました。過去の数値・判断を保存し、現在の結果と区別します。

最新の配送業務移行・保守負担・性能と容量の測定、および採用判断は[配送評価](effect-shipping-evaluation.md)を参照。以下はその前段階の記録。

最新のEffect試作と採用判断は[公開APIによる独立アダプター評価](effect-adapter-evaluation.md)を参照。

2026-11-28。依存ゼロを目的にせず、業務の宣言と実行を安全につなぐ体験へ集中する。Web標準APIで動く方針は維持する。公開済みalpha.6の変更ではなく、次の開発版の作業である。

## 今回の依存

| ライブラリ | 配置 | 用途 |
| --- | --- | --- |
| @standard-schema/spec 1.1.0 | dependencies | 公開型から参照する標準インターフェース。実行時importはしない |
| Valibot 1.5.0 | 開発依存・利用者のサンプル依存 | 外部入力と保存データの検証。コアからはimportしない |
| fast-check 4.11.0 | 開発依存 | 経費の状態遷移列と再送の性質の検査 |
| Effect 4.1.7 | コアの開発依存・独立adapterの実行時依存 | 非公開の配布試作。配布コアからは参照しない |

利用者のアプリは使いたいスキーマライブラリを依存へ追加する。Valibotへ固定するのではなく、Standard Schema V1のスキーマを受け取る。スキーマは検証に加え変換を行うので、入力型ではなく出力型を利用する。

## 公開API

```ts
import { schemaParser } from 'koyuki';
import * as v from 'valibot';
const BookingId = v.pipe(v.string(), v.trim(), v.nonEmpty(), v.brand('BookingId'));
const parseInput = schemaParser(v.strictObject({ id: BookingId }));
const result = await parseInput(body); // body: unknown
if (!result.ok) return result;
// result.value.id is the checked, transformed BookingId.
```

`schemaParser(schema)`は`unknown`を受け、同期・非同期スキーマを同じ非同期境界で扱う。検証失敗は`{ kind: 'SchemaValidationFailed', issues }`を返し、messageとpathを保持する。入力の業務型やエラー名を自動推測しない。スキーマ自体がthrow/rejectした場合は想定外の不具合としてrejectする。検証失敗へ一律変換しない。

`examples/schema-boundaries/booking.tsx`は手書きのtypeof判定・IDの型アサーションをValibotのブランド・object・variantで置き換えた別サンプル。従来の依存なしQuick Startは維持し、選択肢を比較できるようにした。`cancelRequest`は入力・認証済みIDを検証してから実行スコープを作り、ResourceはDBのunknownを復元検証する。構造が正しくても、所有者判定と状態遷移は純粋Workflowが行う。ActorId検証は認証ではない。

スキーマ検証はトランザクションや認可の代わりにならない。永続データの復元にスキーマを使う場合は、業務上の不変条件も含めるか、検証後に既存の業務復元関数を呼ぶ必要がある。今回の予約サンプルは小さな状態モデルのみを扱う。既存の経費復元にある複雑な不変条件を無条件に置き換えてはいない。

## fast-checkで確かめたこと

`src/third-party-properties.test.ts`でseedを固定し、各100ケースを生成する。経費は最大50操作の列で、操作者・状態による独立した期待表、非破壊更新、versionの増分と金額による申請経路を確認する。再送は最大40要求の列で、成功済み要求の再利用・保存失敗後の再実行・実コミット回数をモデルと比較する。失敗時はfast-checkが反例を縮小し、seedとpathで再現できる。

この再送アダプターは一プロセス内のメモリモデルで、並行更新・DBの原子性を証明しない。従来のSQLite競合・rollback・再送のテストは維持する。今回は有限列のランダム検査であり、全状態の形式証明ではない。

## Effectの比較結果と判断

`src/experiments/effect-comparison/approval.tsx`は既存の予算ポリシー付き承認をEffect.genで実行し、JSX・Context・Hook・保存の入口を維持する試作。ルールの失敗とポリシー取得失敗をEffectの失敗へ渡し、Operation境界でKoyukiのResultへ戻す。保存失敗の伝播も検査する。

現行Operationの関数形式は同期の業務計算用なので、Promiseを返すEffectランナーを直接渡せなかった。試作は既存Processの一つのeffectで包んだ。その結果、現行のProcessは削除できず、Resultとの往復変換も増えた。Koyukiの内部ルールtraceも一つの`effect-budget-approval`へ縮み、既存の`check-budget-policy`等をそのまま引き継げないことをテストで記録した。

したがって、この部分導入の比較時点では**Effectをコアの実行基盤に採用しなかった**。これはEffectの機能が不足しているという評価ではなく、この最小置換では独自コードを減らせなかったため。Effectの中断・Scope・サービス・span等を実行基盤全体へ採用するなら別の設計が必要で、今回の比較では性能、バンドルサイズ、再送境界全体の置換は評価していない。neverthrowとの併用も追加していない。

## 検査コマンド

- `npm run check`
- `npm run test:adoption`：Standard Schema、生成列、Effect比較
- `npm run test:schema:package`：別プロジェクトへ開発tgzをインストールし、公開importだけでTS6/7の型検査・宣言生成・宣言consumer・予約操作を実行
- `npm run check:package`：許可した型依存だけがあること、JSの外部importとNode依存がないことを検査
- `npm run test:portable`：ブラウザでNodeのグローバルなしに実行

## 参照

- [Standard Schema V1](https://standardschema.dev/schema)
- [Valibot: ライブラリへの統合](https://valibot.dev/guides/integrate-valibot/)
- [fast-check 4のドキュメント](https://v4.fast-check.dev/)
- [Effect v4](https://effect.website/docs/v4/getting-started)

## 今回の検証結果

`npm run check`、追加7テスト、全1347テスト、`test:schema:package`、`check:package`、`test:portable`が成功。配布物は32個のJSモジュールを検査した。リモートCIにはschema package検査を追加したが、今回はpush・CI実行・npm公開は行っていない。以前の共通保存Hookの未コミット変更も保持している。

## 追加の実行器差し替え試作

その後、既存Processで包まず、同じOperation宣言をEffectで取得から保存・再送まで実行する試作を追加した。内部traceとSQLiteの再送契約を維持できたため、上の部分導入だけでEffectを不適合と判断しない。[実装範囲と残る制約](effect-engine-prototype.md)を参照する。既定実行器は変更していない。

## 要求ごとの中断と採用判断

[追加評価](effect-engine-evaluation.md)で要求単位の中断、両実行器の共通契約、旧実装の利用箇所を確認した。結論は継続検証。現段階でEffectを既定に切り替えず、独自コード削減を達成したとも扱わない。
