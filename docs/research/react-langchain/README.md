# Koyukiをゼロベースで見直す：React × LangChain.js × 関数型の業務モデル

調査日：2026-11-29。これは設計判断と実験の記録であり、新APIの実装完了・講演への完全準拠・React互換の宣言ではない。元の未コミットの改善と公開npm alpha.8は分ける。

後続の[経費authoring試作](../../expense-authoring-pilot.md)では、新しいSDK APIを増やさず通常Hookへ取得・保存・再送をまとめ、変更前後を同じ契約で比較した。以下の調査記録と、そこで未実装とした将来の構成分離は区別する。

## 結論

Koyukiは **「純粋な業務関数を、Reactらしい部品で構成し、型付きの業務操作としてEffectで実行するフレームワーク」** へ絞る。Reactからは部品の境界と宣言の評価方法、LangChain.jsからは処理を合成しても揃う実行・設定・観測、講演からは状態型・Result・I/Oから独立した計算を採る。

中心に置く価値は、業務の型とルールを保ったまま、取得・失敗停止・保存・明示したイベント接続・実行記録の反復を任せられること。Reactの内部やLangChainのクラス階層を再実装することでも、AIエージェントを業務の判断者にすることでもない。

推奨する変更の大きさは、**外側の公開概念を減らし、内側のEffect基盤を維持する**こと。既存の機能数をそのまま新しい入口へ並べ直さない。LangChainへの実行時依存は追加しない。独自Resultは検討し直した結果、現状は小さいデータ境界として維持する判断が妥当。後述のWorkers型の実験が理由であり、独自実装を守るための前提ではない。

## 調査の範囲と証拠

| 対象 | 固定した対象 | 調査方法と限界 |
| --- | --- | --- |
| Reactソース | `edae846a9a17442c00429f2b15375afbfa0376c9` | 公開入口、JSX、Context、Hooks、reconcilerのContextスタック、serverのHook評価・リセット、cacheの境界を調査。全リポジトリの全行を読んだとはしない |
| LangChain.jsソース | `f8879c4b43152a82ca5282306b19df1b84b3dd65` | Runnable、Sequence/Map/Lambda、config、streamEvents、graph、retry、serialization、ALS、代表テストとstandard-testsの契約を調査 |
| React配布物 | `react@19.3.1` | 既存の有効なrea解析を再利用。今回createElement等を実行。ソース参照とnpm版の同一コミットは仮定しない |
| LangChain配布物 | `@langchain/core@1.5.1` | 新たなrea静的解析、公開importの実行・型検査。ソースと配布物の同一性をバージョン名だけで証明しない |
| Effect | インストール済み `4.1.7` | Result.gen/fromResult、公開型のWorkers互換を実験 |
| Koyuki | HEAD `d0e3063…`＋保持したdirty tree | 公開tarball consumer、現行ソース、関連101テスト（71＋30）。前回の全1,397テストを今回再実行したとはしない |
| 3講演 | 保存字幕4034行、既存84話題、公開PDF198頁 | 字幕を基準とするユーザー方針を維持。中心区間の字幕を再読、全84話題を本判断へ対応付け。PDFはhash再確認であり今回全頁を再レビューしていない。原音10区間の未確認は維持 |

reaの対象・件数・不明点は [実験記録](experiments.md)、固定ソースの位置は [ソースメモ](source-notes.md)、全話題の対応は [lecture-map.json](lecture-map.json) を参照する。reaはソースリポジトリの通常の構造調査の代用にせず、配布物の静的観察に使った。`modules: 0`はモジュールや機能が存在しないという意味ではない。

再現用の[runner](../../../scripts/research-framework-reference.mjs)、[検証manifest](validation.json)、[固定ソースmanifest](sources.json)も保存した。

## 1. Reactから引き継ぐべきもの

### コンポーネントは仕事を実行するものではなく、構成を返す

ReactElementはtype・props・key等の記述を作り、Hooksは評価中のdispatcherへ委譲する。公開APIと実行方法が分かれている。Koyukiでも、JSXの評価中にDB・メール・保存を始めない。構成の重複検査や明示した関係の検査は実行前に済ませる。

現在のKoyuki Nodeはevaluateクロージャで、構成の評価と登録を一体化している。即座に壊れているわけではないが、構成図、詳細な診断、要求別スコープとの分離が難しくなる。次の試作では、**未評価の構成値 → 検査された実行定義 → Effect** を分ける。実行定義には普通の関数を保持してよい。seq/parallel/retry/catchを持つ汎用ASTと独自インタープリターを新設せず、その計算表現はEffectを使う。Koyukiが保持する定義は業務ID・依存・保存・発行関係と、構成診断に必要な情報に限定する。全関数をJSONへ直列化する必要はない。外部へ出すinspect情報だけをデータへ投影する。

### propsとContextは「何がどこへ適用されるか」を表す

業務部品に承認方針などをpropsで渡し、Repositoryや信頼された操作者をContextで供給する。横断ルールを含むツリーの意味は親子スコープで表現する。操作の順番はJSXの兄弟順から推測しない。

ReactのContext内部の可変フィールドをそのままサーバーの共有Actorに流用しない。React側もrendererがpush/popやリセットを管理している。Koyukiは同期のHook評価範囲を必ず復元し、実行要求の依存はEffectのContext/Scopeへ接続する。

### カスタムHooksは通常の関数の再利用

useExpensePersistenceのような普通の関数で設定を共有できることを基本にする。共有保存処理ごとにWriter、Group、Factory、Policy等を増やさない。Hooksは構成中の依存参照を意味する。Reactの再描画、状態保持、useEffectの動作まで期待させない説明が必要。

**採用しないもの**：Fiber、reconciliation、DOM、stateful Hooks、描画スケジューラ、StrictModeの実行回数を業務へ持ち込むこと。開発時に宣言を二度検査する案でも、業務I/Oは一度も実行してはならない。

## 2. LangChain.jsから引き継ぐべきもの

### 合成しても揃う外側の契約

Runnableはinvoke/batch/stream/設定/観測を揃える。ただしKoyukiで全ての関数に巨大な基底クラスを継承させる必要はない。純粋なRule、依存を取得するResource、保存まで含むOperationは意味が異なる。共通化するのは、境界での入力・成功・業務エラー・観測の扱いであり、責務の違いを消すことではない。

### 定義と呼び出し時の設定を分ける

RunnableBinding/withConfigは元の処理を変更せず設定を束縛する。Koyukiでは以下の四つを分ける。

1. 定義：操作の安定ID、業務ルール、必要Resource、保存・発行関係。
2. 環境：Repository、外部サービス、構成時の業務方針。
3. 信頼された要求スコープ：認証済み操作者、tenant、実行期限、中断。
4. 観測設定：表示名、タグ、選択capture、traceの出力先。

LangChainのmetadata/configurableの汎用マージを、認可や保存先にそのまま使わない。外部payload由来のラベルが認証済みActorを上書きしてはならない。timeoutは保存を巻き戻した証拠ではない。

### 観測を合成と同時に設計する

streamEventsの親子実行と内部イベントは参考になる。ただしLangChainのstreamEventsは実行を開始するAPIで、既存invokeの観測を後付けするものではない。実験でinvokeの後にstreamEventsを呼ぶと2回実行されることを確認した。

Koyukiの現在のexecute/executeDetailedは同じ経路を使っており、この点を再実装する必要はない。将来イベントストリームを提供する場合も、**一回の実行にresult/report/eventsを紐付ける**。実行ハンドル案は候補であり、今回の新APIではない。購読解除と業務中断の関係、バッファ上限、遅い購読者、完了後の保持、observer障害を先に定義する。EffectのStream/PubSub等を利用し、独自スケジューラを作らない。

payloadを既定でtraceに含めない。LangChainのstreamEventsには入力・出力データが載る例を実行で確認した。これは仕様として有用だが、業務では診断・監査・外部イベントを別に扱い、選択captureを明示する。

### 構成図は明示した構成の図

getGraphは合成を実行せずに観察できる。KoyukiのdescribeFlowも既にその能力を持つ。改善対象は、不変な定義とgraph nodeの識別を揃え、表示名の一致から実行を推測する曖昧さを減らすこと。任意の関数の内部、全状態遷移、DBの原子性を図から推定しない。

## 3. 真似すると講演の目的を損なうもの

### Runnableへ置き換えるだけではResultの合成にならない

`{ok:false,error:'Forbidden'}`を返したRunnableの次にも処理が走った。RunnableSequenceの契約は戻り値の受け渡しで、業務Resultを解釈して停止する契約ではない。一方Koyukiのworkflowは同じ失敗で後続を止めた。汎用Promiseの例外へ業務失敗を押し込めると、講演の明示的なエラー集合という利点を失う。

LangChainの型もそのまま基準にしない。typed pipeは不整合を拒否する一方、調べたRunnableSequence.fromでは途中のnumber→string不整合を型検査が受け入れ、実行時に失敗した。これは調べたバージョン・書式に対する観察で、全LangChain APIが型安全でないという主張ではない。

### リトライは部品へ無条件に足す飾りではない

保存→通知をまとめてwithRetryすると、通知の一時失敗で保存が2回走った。Koyukiでは保存とreceipt/outboxを同一境界で確定し、その後の通知再配送を分離する。Effect.retryも同じで、使う範囲と安全性の分類が必要。汎用的に書けることと、安全な業務契約であることは別。

### 並列化・中断・cacheは意味が違う

調べたRunnableMap.invokeではmaxConcurrency:1でも兄弟2処理が同時に走り、同じRunnableを2箇所で参照すると2回取得した。これを欠陥と一般化せず、並列制御や取得共有がどのAPI境界で効くかを明記する必要がある、という教訓にする。

KoyukiのResource共有は現在、同じ要求・同じ定義参照内に限定したEffect.cachedで実現している。DB接続・操作者・時刻・transaction snapshotを要求間で共有しない。独立と宣言した読み取りだけをEffectで並列化し、書き込みや順序依存の検証を勝手に並列化しない。最初の失敗で止める合成と、独立検証の全失敗集約も分ける。

非協調的I/Oはsignalを中断しても後から完了する。LangChainの実験でもcallerのreject後に副作用が完了した。Koyukiの保存中断・commitMayHaveCompleted・receipt回復の契約は残す。

## 4. Resultもゼロベースで比較した結果

Effect 4.1.7のResult.genは同期的に純粋関数を合成でき、成功・エラー推論と生成宣言からの利用もTS6/7で確認できた。Effectへは`Effect.fromResult`で一度接続できる。直接yieldできると仮定した最初の案は型・実行とも不成立だったので棄却した。

ただしWorkers専用型（@cloudflare/workers-types 5.20261128.1、TS6.0.3/7.0.2、lib ES2022、skipLibCheck:false）では、Effect/Resultのtype importだけでもStorageとglobalThis.cryptoの上流型エラーを再現した。同じ条件のKoyuki Resultは成功した。DOMを足して通した結果と混同しない。

現在の小さいデータResultは、独立した業務関数とWorkers公開境界を守る役割がある。`.ok`参照はframework内16ファイル、src全体221ファイルにあり、移行はResult定義の差し替えだけでは済まない。件数は単純な検索で、すべてが変更必須という見積もりではない。

**判断：当面はデータResultを維持し、汎用的な実行・合成・失敗伝播はEffectへ委譲する。** Effect Result全面採用は、Workers公開型の解消、成功/error型・データcodec・保存結果・既存イベントの互換、単体テストの書き心地を同じ例で確かめてから判断する。Effectのデータモジュールを使うこと自体は純粋性と矛盾しない。ライブラリ依存と副作用は別概念。

## 5. Koyukiの最終的な責務

```mermaid
flowchart TD
  A[状態型・独立した純粋関数・Result] --> B[型を保つWorkflowの合成]
  C[関数コンポーネント・props・Context・Hooks] --> D[検査された業務操作の定義]
  B --> D
  D --> E[EffectのContext・Scope・実行・中断・観測]
  E --> F[RepositoryのCAS・原子的な状態/receipt/outbox保存]
  F --> G[確定後のイベント配送]
  E --> H[選択captureと実行trace]
```

| 境界 | 残す意味 | 任せるもの |
| --- | --- | --- |
| Domain | 状態の直和、検証済み情報、権限、金額、遷移 | TypeScriptと純粋関数。Applicationを要求しない |
| Composition | 業務単位の部品化、依存の範囲、宣言参照の接続 | JSX・props・通常Hook。構成中の業務I/Oは禁止 |
| Declaration/compile | 型の対応、重複、循環、未接続、安定名、inspectの投影 | Effectへの薄い変換。独自実行ループは作らない |
| Runtime | 業務エラーとdefect/中断の区別、実行境界 | Effectの合成、並列、Scope、retry、Context、Stream、span |
| Persistence | CAS、操作/入力/操作者の一致、receipt、outbox、監査 | Repository/adapterの明示的な原子性。Effectだけでは保証しない |

### JSXの役割を明確にする

JSXは業務部品の包含・方針・依存の範囲に使う。各業務ステップをValidate/Saveタグにして縦に並べることは推奨しない。実験では、各Stepのpropsは正しくてもnumberの次にstring処理を並べたJSXは型検査を通る。共通のJSX.Elementへ型が消えるためであり、接続安全性には明示的な型付きの関係が必要。

業務の順番は、現在の型付きworkflow.thenや通常関数の合成に残す。Resourceの取得関係とイベントの送り先も宣言参照で明示する。JSXに型付きのpropsでWorkflowを渡すことは可能。見た目の宣言性と型安全性を別々に評価する。

### 小さい推奨入口

初学者へ最初に見せるのは、状態と純粋関数、workflow、Context、defineOperation、Operation、createApplication（要求別ならtemplate）の一本道。Resourceは複数取得・共有が必要な段階で導入する。Command/Action/Process/Target/business/Program/別Applicationを同列の「どれでも選べる入口」にしない。

削除を急ぐのではなく、各公開APIを推奨/移行対象/業務契約/開発ツールへ分類し、利用先と振る舞いの移行を確認してから整理する。旧名を全て互換aliasへ残すことも、テストを消して削減量を増やすこともしない。workflow.tsに混在する旧Mutation/htの表現と、純粋な業務合成は分離候補。ただし現時点で未使用とは断定していない。

## 6. 現在のAPIで成立する出発点

以下は新API案ではなく、既存の公開APIを使う構成方針。各importや業務名の詳細は既存の経費例を使う。

```tsx
const approval = defineOperation('expense.approve.v2', operation => ({
  ...useExpenseChange(operation), // Repository・save・receiptの普通の共有Hook
  execute: approveExpense,       // 独立した純粋関数の合成
}));
function Expenses({ policy }: { policy: ApprovalPolicy }) {
  return (
    <ApprovalPolicies.Provider value={policy}>
      <Operation operation={approval} />
    </ApprovalPolicies.Provider>
  );
}
const template = createApplicationTemplate(
  <Repositories.Provider value={repositories}>
    <Expenses policy={policy} />
  </Repositories.Provider>
);
// 認証済みActorを要求ごとに供給する。mutableな共有値へ上書きしない。
const requestApp = template.scope(children =>
  <Actors.Provider value={authenticatedActor}>{children}</Actors.Provider>
);
const result = await requestApp.execute(approval, input, { signal });
```

これは構成方針の断片であり、単独でコピー実行する完成コードではない。useExpenseChange等はアプリ側の関数。実行可能な公開importの比較はfixtureを参照する。

現在のtemplateはscopeごとに新しいhandlerを構築する。この事実を隠して「一度コンパイルすればActorも動的に差し替わる」と説明しない。次の比較で静的な環境だけを共有し要求の値をEffect Contextで供給する方式を試す。ただしuseContextが構成時に返す値と、実行時に解決する依存を混同しない。Actorを閉じ込めたhandlerを要求間で再利用しないことを優先し、性能差は測って判断する。

## 7. 代替案を比較した判断

| 案 | 利点 | 主な問題 | 判断 |
| --- | --- | --- | --- |
| 現行API群をそのまま増やす | 移行が少ない | 選択肢・型推論・観測の経路が増え、最初の学習が重い | 採らない |
| React風構成＋型付き業務宣言＋単一Effect | 既存の純粋関数と保存契約を保ち、反復をまとめられる | 構成と実行の段階、少数の型付き契約を設計し直す必要 | 推奨 |
| LangChain Runnableを直接業務基盤にする | 合成・設定・graph・イベントが揃う | ResultのE、保存、再送、Scope等をさらに実装し直す。Effectと基盤が二重化 | 採らない |
| EffectのAPIをそのまま利用者の標準入口にする | 独自ラッパーが最少 | React経験者へEffectの環境・型・generatorを標準学習として要求する | 高度な統合口の候補。標準の書き方にはしない |
| 本物のReact rendererとして業務を動かす | Reactの仕組みを使える | 再評価と一度だけの業務処理の意味が違い、永続化契約は得られない | 採らない |

LangChainの現在の巨大なmonorepoや基底クラスをコピーしない。公開入口/構成/定義/Effect変換/永続化/観測/テストを責務で分ける。Koyukiの規模では同一パッケージ内のmodule分離から始め、adapterは必要な依存単位で分離する。パッケージ数を設計品質の指標にしない。

## 8. 実装へ進む順序と受入条件

### P0：講演の核を守る比較用契約を固定する

経費の申請・上長/経理承認・取り下げ、予算取得を挟む承認、会員登録→outbox→人の確認を同じ操作契約で比較する。純粋関数単独、直和で不要状態を減らすこと、検証省略/不正接続の型拒否、独立検証のエラー集約、業務失敗と例外の分離を維持する。QueryをMutationの集約や保存へ無理に通さない。

保存失敗で配送しない、通知失敗で保存結果を失わない、guard拒否でreceiptを含むI/Oを始めない、同時再送/CAS/入力不一致、receipt失敗時rollback、commit応答不明、要求間のActor/入力/Repository分離、中断後のI/OとScopeを合否条件にする。講演の要件と、Koyukiが追加した運用契約をラベルで区別する。

### P1：一つのauthoring経路と検査された定義を試作する

現在のdefineOperation、JSX、Hookの二種類の宣言形式と型推論を棚卸しし、業務3例に必要な最小の経路へ寄せる。全体改造の前に、一つの業務で未評価の構成値/検査済み定義/Effectの分離を試す。重複・循環等のエラーは構成位置と安定操作名を含め、I/O開始前に返す。多相推論をanyや無検証assertionで通さない。

受入：別プロジェクトの公開import、TS6/7、生成宣言のconsumer、不正接続の負例が成功。JSX評価だけのI/Oは0回。既存のworkflowと同じ結果・エラー集合・trace・保存回数。増えた必須概念数も記録する。

### P2：要求スコープ・共通観測・inspectを揃える

要求ごとのEffect環境と、構成時のContextを設計上分ける。一つのApplicationを共有する方式を試すなら、Actorを読むタイミングまで定義する。既存templateを使う方式と構築/warm実行を同じ条件で測る。

traceは実行ID、親子span、安定operation ID、表示名を区別し、入力は既定非収集。静的inspectはI/Oなし、observerを付けても保存回数・結果不変。AsyncIterableを足す場合は同じ一実行への観測であること、購読解除だけで保存を中断しないことを検査する。LangChainのcallback managerをコピーせずEffectへ投影する。

### P3：公開面・教材・実装の重複を減らす

上の比較が通ってから旧入口を移行し、同じ振る舞いの試験を残して削除する。Rootの推奨入口と完全Referenceの対応表を作り、Learnは状態→純粋関数→合成→JSX/props→Context/Hook→保存→再送/通知の順にする。Reactの見た目より、同じ一つの業務へ段階を積み上げられることを優先する。

AI課題で手書き接続・重複注釈・ヒント数・診断から修正できたかを記録する。人間の協力者不在を実装の停止条件にせず、人間の評価を実施済みとも呼ばない。既存Issue #9〜#13はこの方向の教材・評価部分と対応するが、今回無断でIssueの範囲を変更していない。

## 9. 完了・未完了の線引き

今回完了したのは、固定ソースの比較、reaの配布物解析、16実行比較、TS6/7の型・宣言consumer、Workers Result型の反例、講演84話題との設計対応、移行判断の文書化。

本体の公開API・実行器の新規移行はしていない。新しい構成値compiler、要求別実行環境の再設計、AsyncIterable観測、旧入口の削除、Effect Result全面採用、APIの一般的な使いやすさの証明は未実装/未評価。上流全テスト、今回の全1,397テスト、実ブラウザ・workerdでの新設計実行も未実施。今回の調査から「講演全内容を完全実装した」とは言わない。

調査で前回の削除後に残った講演JSONの証拠パスを検出した。削除済みの実験用再exportを、実体のあるcomposition.tsへ計11参照修正した（4 JSON）。判定status、字幕hash、時刻、発話内容は変更していない。旧JSONはignored成果物へ保存し、字幕構造検査・講演記録9試験を再実行した。前回の完了報告でこの検査漏れがあった点もここに記録する。

コミット・push・npm公開・本番デプロイ・既存実DBへの変更は行っていない。研究consumerの依存はignored artifacts内だけで、本体にLangChainを追加していない。
