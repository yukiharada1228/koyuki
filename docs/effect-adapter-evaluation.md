# 公開APIだけのEffectアダプター：実装と採用判断

> この本文は移行前の評価記録です。現在の未公開版は[Effect単一基盤](effect-unification.md)へ移行しました。過去の数値・判断を保存し、現在の結果と区別します。

最新の配送業務移行・保守負担・性能と容量の測定、および採用判断は[配送評価](effect-shipping-evaluation.md)を参照。以下はその前段階の記録。

2026-11-28の未コミット開発版。結論は**継続検証**。公開APIだけの独立配布検証が成立するところまで進めるが、既定実行器の全面切替・npm公開・pushは行っていない。

## 構成と利用例

- `adapters/effect/`：privateな検証用パッケージ`@koyuki/effect-prototype`。Effect 4.1.7を実行時依存に持ち、Koyukiをpeer依存にする。名前の取得・登録はしていない。
- `src/framework/engine-contract.ts`：`koyuki/experimental`から型として公開する実行器契約。
- `src/framework/engine-host.ts`：宣言を解釈し、要求ごとに実行能力を作る内部ホスト。
- `src/framework/engine-definition.ts`：内部の宣言型。公開入口ではexportしない。

```tsx
import { createApplication } from 'koyuki/experimental';
import { effectEngine } from '@koyuki/effect-prototype';
const app = createApplication(tree, { engine: effectEngine() });
await app.execute(approval, input, { signal: controller.signal });
await app.executeDetailed(approval, input, {
  input: (_value, step) => step,
  result: result => result.ok,
}, { signal: controller.signal });
```

JSX・props・Context・カスタムHooks・業務関数の記述は変わらない。業務関数にEffect型や注釈を要求しない。コアの実行時依存にEffectを追加していない。

## 以前の内部依存と責務の移動

| 旧アダプターの依存 | 現在の担当 |
| --- | --- |
| Workflowクラスのinstanceofと非公開observeEvaluation Symbol | ホストの`calculate` |
| Resource/ProcessのbindDetailed・invokeDetailed | ホストの`load`・`calculate` |
| registerDetailed WeakMapへの登録 | ホストのmountEngine |
| StageObserver・StageReceiver・scopeと中断後の通知抑止 | ホストの要求ローカル観測寿命 |
| describeDecision | ホストのcalculateが返すplan |
| snapshotData | ホストのsnapshot・commit |
| collectPublications WeakMap | ホストのcommit |
| Result・Trace・ReplayTraceなどの型 | 公開`koyuki` import |
| ExecutionAbortedの生成 | ホストのinterrupted |

内部機構をそのまま公開する代わりに、実行器は読み取り専用メタデータ`{name, replay, snapshotInput}`をcompileし、`runDetailed(input, invocation, options)`を返す。invocationは要求ごとに新しく作る。生のWorkflow・Resource・保存関数・observerや非公開Symbolは渡さない。

`OperationInvocation`の能力はsnapshot、load、calculate、commit、lookup、resolveAfter、interruptedだけ。load/calculateはResult・trace・planを返し、ホストが内部ルールを観測する。Effectは順序、Result失敗による停止、割り込み、Scopeとコミット中の割り込み延期を担当する。イベントprojection・保存へのenvelope引き渡し・保存成功後の公開はホスト、配送と通知失敗の分離はApplication、原子的保存・receipt・CAS・outboxはRepositoryに残る。

defineOperationが入力→Resource→計算→保存→エラーの接続を検査してから、実行器境界で値をunknownへ消去する。アダプター内にanyや接続を隠す型アサーションはない。再送の成功値は実行時にcommitted/replayed envelopeを確認する。実行器は信頼する拡張コードであり、unknownの能力を誤順序で呼ばないことまで型で証明する契約ではない。ホストは別のProcess風ランナーを構築せず、各能力の解釈と診断だけを担当する。

### 中断の契約

第3引数のcaptureと第4引数のoptionsの区別を維持する。executeは第3引数がoptions。要求AのsignalはBと共有しない。既定実行器はsignalをI/O前にCancellationUnsupportedで拒否する。

取得・計算中の中断は以降の保存を止める。非協調的PromiseのI/O自体は停止しないが、中断後の通知は抑止する。commitはイベント準備と保存を含み、開始後はEffectのuninterruptible境界でアダプター応答を待つ。中断が保存済みか判定できない場合はExecutionAborted(commitMayHaveCompleted=true)となる。同じrequestId・同じ入力で永続receiptを確認して回復し、無条件に業務を再実行しない。完了を通知済みの成功は後のabortで取り消さない。Scope解放の例外は中断に隠さずdefectとして返す。

## 予算承認から二重実行基盤を除去

旧`effectApproval`はEffect.runPromiseをProcess.effectの中で実行していた。これを削除し、`approval.tsx`を次の宣言へ置き換えた。

```text
expenseContext → resource:authorize-approval → resource:read-budget-policy
  → workflow(check-budget-policy → approve) → commit
```

認可は既存の純粋なvalidateApproval、予算判定と承認は既存のapproveWithBudgetPolicy。認可失敗時に予算Repositoryを呼ばず、予算取得失敗・限度超過・例外時には保存しない。Processの内部実行もEffect.runPromiseの入れ子もない。認可は取得の前提なのでResourceの依存として表し、traceには`resource:authorize-approval`が残る。従来の同名Workflow traceと完全に同じ表示ではない。

`replayedBudgetApproval`はSQLite receipt・イベント付き保存にも接続する。通常の承認と予算付き承認でreceiptを取り違えないよう、安定した操作名と利用者requestIdのJSONタプルをreceipt IDに使う。再送時は予算取得を再実行しない。既存の`budgetApprovalProcess`は他の利用箇所と比較用に保持する。

## 配布物検証の方法

`npm run test:effect:package`は以下を実行する。

1. 開発版Koyukiをpackする。
2. 独立した一時ディレクトリへアダプターのソースとmanifestをコピーし、Koyuki tarballをインストールして型検査・宣言生成・packする。
3. 別のconsumerへ両tarballをインストールする。
4. 既存の共通契約・中断・予算承認テストを、**import先だけを公開入口へ変更して**型検査・実行する。frameworkソースはコピーしない。期待値は変更しない。
5. TS7/6で公開Operation・アプリ・optionsの宣言生成と宣言からの利用を検査する。
6. インストールされたパッケージをブラウザ向けにbundleし、Nodeグローバルを渡さないVMでtrace・capture・中断分離・Scopeを検査する。

ソース開発用のignored symlinkは`prepare-effect-adapter.mjs`が作る。この配布物検証ではsymlinkもcompiler pathsも使わない。ソース同士の比較だけを配布物検証と呼ばない。

### 発見した既存の宣言生成制約

低レベルの`expenseModel`・`expenseReplayCommands`を含むテスト補助関数の推論型まで丸ごと宣言生成すると、TS7でTS2883（非公開入口のEvaluation・View・Errors・ReplayCommandを命名できない）が発生する。今回の実行器接続の問題ではないが、旧APIの配布型の課題として残す。共通試験全体は型検査・実行し、宣言生成は今回の公開authoring Operation・Application・optionsとadapterに対して行う。低レベルAPIを含む全ソースの宣言生成が成功したとは主張しない。型アサーションやskipLibCheckで回避していない。

## 削除と残存

- 旧ソース実行器152物理行を削除し、adapter 61行、内部host 100行、公開型契約30行、内部宣言型17行へ再構成した。これはコード削減ではなく責務の分離であり、単純合計は増えている。宣言型の一部はauthoringから移動したもの。
- 旧部分試作のEffect計算ラッパーと、予算承認のProcess.effect接続を削除した。Processのnamed import利用ファイル数は32→31。
- Command/Action/Process/withReplayの旧モジュール削除は**0**。他の公開API・テスト・既定実行器が必要とする。
- 互換Processの詳細実行はホストcalculateに残る。その形を渡せば旧Processランナーも動く。移行した予算経路と純粋Workflow経路は利用しない。
- Result↔Effect成功/失敗の変換はadapter内value/resultOfに残る。コアResultとEffectを両方維持する費用。
- Resourceグラフの取得・cache・診断、永続化契約、イベント配送、Viewの制御はKoyukiに残る。Effectで全部置き換えたとは扱わない。
- 旧4モジュール321行は調査範囲であり、削除可能量ではない。inventoryはASTのnamed value import件数であり、到達可能性や削除量の証明ではない。

## 判断

**継続検証**。公開境界だけで要求の隔離・Scope・割り込みを利用できる独立アダプターとなり、業務APIへEffectを漏らさずに済む点は利点。一方、独自コード削減はまだ示せず、既定実行器との二重保守も残る。初期化コスト・bundle容量・性能・本番Workers・人間の使いやすさ・長期的な診断API安定性は未評価。既定切替を決める前に、互換Processの利用範囲をさらに一つ移行して保守費用と性能を測る。

検証結果は末尾へ確定値を追記する。未コミット作業を保持し、npm公開・pushは行わない。

## 確定した検証結果

- `npm run check`：成功。
- `npm test`：**1377成功**。
- `npm run test:effect:engine`：**29成功**（20が既定/Effect共通、9がEffect・中断固有）。
- `src/effect-comparison.test.tsx`：**4成功**。予算結果・失敗・認可前のI/O停止・内部trace・SQLite再送を確認。
- `npm run test:effect:package`：**33成功**。同じ上記試験をtarball consumerで実行。TS7.0.2/6.0.3の型検査・公開業務宣言の宣言生成・生成宣言からのconsumer検査、実行時options伝達も成功。
- `npm run test:authoring:package`：TS7/6、Node型なしの既存authoring配布物検証、三業務SQLiteとnegative control成功。
- `npm run check:package`：36個のコアJSモジュールはローカルimportのみ。公開宣言とNode型なしconsumer成功。
- `npm run test:portable`、`npm run test:effect:portable`、独立adapterの配布物VM検証：成功。
- `npm run test:declarations`：47成功。`npm run test:model-template`：4成功。
- inventory生成/整合検査、`git diff --check`：成功。

実ブラウザ・本番Workers・性能/容量測定・GitHub上のCIは未実行。CI設定には配布物試験を追加したが、リモート成功の主張ではない。実行ログは`/tmp/koyuki-independent-*.log`、配布物の検証用一時ディレクトリは同ログ冒頭に記録する。既存の未コミット成果と生成済み10ファイルを保持。全変更未コミット、未公開、未push。
