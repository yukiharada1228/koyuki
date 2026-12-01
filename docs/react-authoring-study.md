# React APIの書き心地を評価する

この資料は、保守者による契約検査と、参照解答を渡さない別AI一件の初回試用を分けて記録します。人間の評価は未実施です。現在の検査結果は[受け入れ監査](completion-audit.md)、過去の詳しい経緯は[整理前の全文](../artifacts/react-dev-fidelity/authoring-study-organization/README.md)から確認できます。

## 課題と評価の範囲

[課題](../scripts/fixtures/react-authoring-study/TASK.md)は、既存の経費部品へ保存しない申請プレビューを追加し、propsで承認上限を変え、二つのrootの操作者を分離することです。プレビューは純粋な業務workflowのinspectを使い、実行を予約したり、後続保存の正しさを保証したりするAPIではありません。

保守者の参照解答は[extension.tsx](../scripts/fixtures/react-authoring-study/extension.tsx)です。既存業務と同じProvider・props・カスタムHookを使い、操作宣言をJSX登録とexecuteで共有します。新たなKoyuki APIや、個別の保存・再送・失敗伝播を追加しません。これは実装を知る側の解答で、初見評価ではありません。

`npm run test:docs:examples`は実配布物を独立プロジェクトへ入れ、TypeScript 6/7の型検査・宣言生成・生成宣言consumerと開発/本番実行を行います。成功/Forbidden、プレビューとrender中の業務I/O禁止、上限による保存停止、props更新、receipt再送、不正ID/欠落入力の拒否を検査します。MemoryExpensesによる試用なので、SQLite/D1の永続性をこの評価の成果にしません。

## 参加者へ渡した環境

[凍結したproject](../artifacts/react-authoring-trial-5wLLyI/project/README.md)には、当時のtarball、Learn/Referenceのテキストsnapshot、既存経費例、空のstudy/extension.tsxを用意しました。参照解答は別のmaintainer-controlへ置きました。元リポジトリ、実装履歴、参照解答、assessor、package実装JSは参加者の閲覧対象外とし、公開d.tsと業務例は許可しました。テキスト資料による試用で、Webサイトの操作評価ではありません。

これは手順による情報の制限で、OSによるアクセス隔離ではありません。[manifest](../artifacts/react-authoring-trial-5wLLyI/manifest.json)は準備時点の資料・設定・oracleのhashと版を保持します。準備した59ファイルを試用前に確認し、提出後は回答以外58ファイルを照合しました。参加者の解答・結果・実施状態は凍結manifestと分けて保存しています。

保守者用positive controlはTS6/7・生成宣言・開発/本番で成功しました。approvalLimitをoptionalへ変えた既知の不正解は実行検査だけなら成功しても、両コンパイラーの宣言検査で拒否しました。これは判定設備の確認であり、参加者の失敗ではありません。準備時のtsx設定の失敗と修正も元の記録に保持します。

## 別AIによる初回試用の結果

利用者の明示的な選択を受け、`fork_turns: none`の別workerへ、準備したprojectだけを使う課題を依頼した。実装履歴・参照解答・非公開JS・assessorを読まない手順とし、業務例・公開文書・公開d.tsを許可した。参加者はこれらの制限を守り、追加ヒントなしで取り組んだと報告している。OSのアクセス制御による隔離や、同じモデル系列からの統計的独立性を主張するものではない。

- 最初の`npm run check`は成功。TypeScript 7.0.2の型検査完了時刻は2026-11-29T23:11:52.401234Z。
- 最初の`npm run assess`も成功。TypeScript 7/6、生成宣言consumer、開発/本番実行を含む。両実行の出力はsaves=2、delivered=2、policy=[2000,5000]だった。
- 型診断、失敗した判定、追加ヒントは0件。提出コードにはany・型アサーション・Effect固有型、手書きの保存/再送/Result失敗伝播を追加していない。操作名は一回だけ宣言してJSXと共有した。
- 型の記述はLoaded入力、Pickによる操作入力、操作宣言の入力/ReturnType、nullable Actor Context、必要なpropsに残った。Contextを読むuseActorは普通のカスタムHookである。
- 主な資料確認はWorkflow.runとinspectの違い。参加者は「trace付きの純粋なプレビュー」の導線と、既存サービスと追加Providerを合成する最小例を改善候補に挙げた。これは一件のAI評価で、React経験者一般の容易さや人間の使いやすさを証明しない。

記録上の制約として、最初のREADME/TASK閲覧が時刻記録より前だった。正確な試用開始時刻は不明であり、初回成功までの所要時間は算出しない。個々の最初の開発実行の時刻も未捕捉で、2026-11-29T23:11:54.731359Z〜23:11:59.638167Zのassess実行区間内に成功したことだけ確認できる。

提出後、保守者がmanifestの解答以外58ファイルを再照合し、文書・経費例・判定・設定・lockfile等はすべて一致した。二つの検査前snapshotは提出回答と同一で、check/assessの終了コードはいずれも0。判定を参加者へ合わせて変更していない。準備時のpositive/negative controlはそのまま保持した。

証拠は `artifacts/react-authoring-trial-5wLLyI/` の submitted-answer.tsx、participant-preflight.json、participant-assessment.json、execution.json、project/logs/report.md・chronology.md・commands.jsonlと生のstdout/stderr。保守者の参照解答とは別ファイルとして保存している。試用後の資料修正は、参加者が読んだ凍結資料へ遡及適用しない。


## 試用で分かったことと残る負担

独立したTypeScript関数、普通のContext・props・カスタムHookで課題を表せました。型注釈は業務入力、操作宣言の入力/出力、nullable Context、propsに残ります。出力型をReturnTypeから導けても、後から渡すハンドラーから操作宣言へ逆推論するAPIではありません。型注釈ゼロや、人間一般への自然さは証明していません。

操作の宣言とJSX登録は別です。既存ExpenseServiceのprivate Contextは公開せず、追加部品はpropsからアプリ所有のProviderを構成します。actorの供給が二箇所に残る点を、特権的なContext共有APIの追加だけで解決しません。経費の共通Hook/adapterにある業務入力の組み立てと保存後通知も、各操作へ複製される汎用ランナーとは区別します。

## フィードバックを反映した教材

- Learnの[状態と純粋関数](../website/content/learn/domain.md)に、結果だけのrunとtraceも返すinspectを説明しました。両方呼べば二回実行になり、任意のI/Oを止めるDry Runではありません。初版の表が狭い画面で過剰に折り返されたため、短い箇条書きへ修正しています。元の画像と修正記録は[authoring-trial-feedback](../artifacts/react-dev-fidelity/authoring-trial-feedback/)に保持します。
- Provider合成の最小例を[経費の教材](../website/content/learn/expense-workflow.md)へ接続しました。既存ExpenseServiceと追加プレビューをアプリ所有のProviderで組み立て、approvalLimitをpropsへ揃えています。[検証記録](../artifacts/react-dev-fidelity/provider-composition-lesson/review.json)を参照してください。

これらは試用後の改善です。参加者が読んだ資料や提出解答へ遡及適用せず、再試用の成功とも扱いません。

## 保守者による追加の改善

以下は別AIの試用結果ではありません。詳しい変更前後・途中の失敗・当時の検査件数は各記録へ分離します。過去の件数を現在の全体検証に合算しません。

| 対象 | 改善・制約 | 記録 |
| --- | --- | --- |
| 宣言のexport | TS2883を解消し、既存公開型でreadonlyとエラー型を保つ。inline bindの推論には制約が残る | [宣言の可搬性](../artifacts/react-dev-fidelity/declarations-reference-example/) |
| generic要求型 | businessのloaderが既に受け取る要求型を維持する。任意の高階generic関数の全面保証ではない | [要求型の検証](../artifacts/react-dev-fidelity/generic-declaration-review/) |
| 配送adapter例外 | 保存後のrejectを通常の業務失敗に変換せず、receiptで回復して二重保存しない | [通知失敗](../artifacts/react-dev-fidelity/delivery-failure-contract/) |
| 最初のプロジェクト | Quick Startの説明と同じ最小ソースを独立consumerへ用意する。SQLite予約例は別の実例として維持 | [準備コマンド](../artifacts/react-dev-fidelity/quick-start-workspace/README.md) |

## 記録の保持と限界

[整理前の全文](../artifacts/react-dev-fidelity/authoring-study-organization/README.md)はbyteを変えずに保存しました。本文中の過去の版・行番号・件数も当時の記録です。この整理は再試用・新しい契約検査・SDKコード削減ではありません。artifactはGit対象外のローカル証拠で、clone・npm・利用者向けサイトには含まれません。

## 公開alpha.10を使う予約業務の追加評価

[予約業務の評価](booking-alpha10-study.md)では、公開npm版だけを使う独立プロジェクトで作成・変更・キャンセル、SQLite/CAS/receipt/outbox、Context/Hook/propsを実装しました。これは保守者AIの追加利用であり、上記の別AI初回試用や人間の評価とは区別します。公開版の導入説明とcapture・再送の境界を、alpha.11の改善候補として記録しています。

## 公開alpha.12での予約部品の再構成

[props・Context・Hooksの別AI試用](booking-alpha12-authoring-study.md)では、すでに存在するキャンセル期限の構成を伏せ、公開npm版と利用者向け資料から再構成してもらいました。追加SDK APIなしで、型・宣言・各20契約検査をTS6/7・開発/本番で通過しました。準備環境の欠落、再送結果に関する試用時の誤解、ログ・情報制限の限界は別に記録しています。人間の評価ではありません。
