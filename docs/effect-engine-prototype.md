# Effectを実行器にした経費承認の試作

現在の独立アダプターは[公開境界の評価](effect-adapter-evaluation.md)を参照。

要求単位の中断API・共通契約・採用判断は[追加評価](effect-engine-evaluation.md)を参照。以下は初回試作の範囲と検証記録。

2026-11-28。前の比較は、既存Processの中にEffectを差し込んだものだった。今回は、同じ`replayedApproval`宣言を使い、取得・純粋計算・保存・receipt検索と解決をEffectの一つのprogramで実行する。実験の範囲は経費の承認一経路であり、フレームワーク全体の移行完了ではない。

## 利用者側の形

`src/experiments/effect-comparison/application.tsx`では、既存のRepository ContextとOperationをJSXで構成し、実行器だけを指定する。

```tsx
const template = createApplicationTemplate(
  <ReplayExpenseRepositoryContext.Provider value={repository}>
    <Operation operation={replayedApproval} />
  </ReplayExpenseRepositoryContext.Provider>,
  { engine: effectEngine() }
);
const managerApp = template.scope(children => (
  <ActorContext.Provider value={authenticatedManager}>{children}</ActorContext.Provider>
));
await managerApp.execute(replayedApproval, request);
```

`h`、`Operation`、`createApplicationTemplate`は既存のauthoring API。`engine`オプションと`OperationEngine`は今回追加した実験的な差し替え境界。`effectEngine`そのものはソースの実験ディレクトリ内にあり、配布パッケージの公開exportには追加していない。Effectも引き続き開発依存。

業務の状態型、Resultを返す純粋なルール、Workflow、Resource、Operationの定義、Repository portは変更していない。利用者にEffect.genやEffect固有のサービス型を書くことを求めない。実行器の定義は一度Provider内で組み立て、操作者とRepositoryはスコープごとに取得する。

## 実際に置き換えた部分

| 責務 | 既定実行器 | この経費経路のEffect実行器 |
| --- | --- | --- |
| 取得→計算→保存 | Command / Action / Processによる接続 | Effect.genと失敗チャネル |
| 想定失敗で停止 | 独自実行器 | Effect.failとmatch |
| receipt検索・不明コミットの解決 | withReplay | 同じ契約のEffect program |
| 実行単位のリソース解放 | この形の共通Scopeはなし | acquireReleaseとscoped |
| 中断 | 実行器の共通APIはなし | runPromiseのAbortSignal |
| 保存中の中断 | 共通の制御はなし | 保存stageをuninterruptibleにする |
| 純粋な業務関数の内部trace | Workflow評価 | 同じWorkflow評価を計算として利用 |
| JSX・Hooks・Guard・イベント配送・view | authoring側 | authoring側に維持 |
| DBの原子性・排他制御・永続的receipt | Repository | 同じRepositoryを利用 |

`engine.ts`はCommand、Action、Process、withReplayの実行器を生成・呼び出さない。業務Workflowの同期評価とResource取得、trace/captureの機能は再利用している。互換のため、Effect実行器にも既存ProcessのようなrunDetailed対象を呼べる分岐はあるが、この移行経路の`replayedApproval`は純粋なWorkflowなので、その分岐は使わない。

EffectへのResult変換は実行器へ集約した。業務関数のResultをなくしたわけではない。内部のResult接続とEffectの接続を全く同一のものにしたとも言わない。

既定実行器は他の業務と比較試験のため残している。そのため**リポジトリ全体から削除できた独自実行コードは現時点で0行で、試作・差し替え口・試験の分だけ総量は増えた**。確認できたのは、この経費経路で旧実行器への依存を外せること。全移行後の削減量や保守負担が改善することまでは証明していない。永続的な再送のルール・traceの橋渡しはEffectを使ってもKoyuki側に残る。

## 検証した契約

`src/effect-engine.test.tsx`は同じ宣言を既定実行器とEffect実行器に渡し、SQLiteに保存する。

- 初回committed、同じ要求は業務load/saveをせずreplayed。入力違いはIdempotencyConflict。
- authorize-approval / approveの内部trace、選択値captureとlive spanが残る。
- 同じtemplateから作った操作者別scopeを並行実行しても、所有者に上長の権限が混ざらない。
- Guard拒否はreceipt・業務I/Oを開始しない。
- 保存失敗時はイベント配送を開始せず、通知失敗時は保存済み業務の成功を保持する。
- コミット後に応答が不明になった場合、receiptから成功を復元し、DB再接続後にもreplayedとなる。
- 同時に届いた同一要求は一回だけcommitted。原子性を保証するのはSQLiteアダプター。
- receipt書き込み失敗は状態もrollbackし、修復後に再実行できる。
- 保存前の中断は保存を行わず、Effect Scopeの解放処理を実行する。
- 保存開始後の中断はアダプター完了まで遅らせ、呼出しが中断された後もreceiptで成功を回収できる。
- 通常の非再送操作でも保存失敗と業務拒否が保持され、想定外の例外は業務Resultへ変換せずrejectする。

`npm run test:effect:portable`は実際にこの構成をブラウザ用にbundleし、process / Buffer / requireのないVMでJSX登録、内部trace、保存と再送を実行する。bundleに外部importがないことも確認する。これは実ブラウザ・Workersの本番配備試験ではない。

## まだ残る判断

- 初回はengine単位だったsignalを、その後の追加評価で要求単位へ変更した。`execute`の第3引数、`executeDetailed`の第4引数へ指定する。
- Promiseを中断しても、RepositoryがAbortSignalに対応していなければ進行中の通信自体は止まらない。今回保証するのは後続の保存を開始しないこと。保存開始後はreceiptでの回復を優先する。
- 中断の公開契約は追加評価に記録した。EffectのspanとKoyukiの内部ルールspanの統合、OpenTelemetryのexport、viewとイベントキューの実行基盤統合は未実施。
- 実験的engine portは型検査済み定義を内部でunknownへ消去する境界。業務の接続検査を弱めるものではないが、engine実装者が正しい結果契約を守る責任はある。
- Effect本体の性能・バンドルサイズ・長期互換性と全面移行コストは未評価。

## 判断

前の部分導入で失われた内部traceは、実行器を差し替える構成では保持できた。Effect Scopeと中断を利用して、既定実行器にはなかった動作も検査できた。したがって「Effectは不向き」という判断はしない。

一方、これだけで既定実行器を全廃する根拠にはならない。次の判断点は、公開する中断とScopeの契約、trace統合、実行器全体を移した場合の独自コード削減と負担である。今回の試作は、その比較を行える状態を作ったもの。

## 今回の検証結果

`npm run check`、Effect実行器の10テスト、全1357テスト、`test:authoring:package`のTS7.0.2 / TS6.0.3型検査・宣言生成・宣言consumer、`check:package`、既存`test:portable`、追加`test:effect:portable`が成功。CI設定にもEffectのportable検査を追加したが、リモートCI・npm公開はしていない。試作と以前からの変更は未コミットで維持している。
