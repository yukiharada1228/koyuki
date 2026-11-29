# #13: 固定課題による独立AI試用

2026-11-29。ユーザー指定の独立AI試用を、親の会話・実装を継承しない別エージェントで実施した。これは人間のReact経験者による評価ではなく、AIがReactの概念から試した一例。保守者の既存テスト成功だけで使いやすさを評価しない。

## 試用パックと再現

- 課題・許可資料・追加ヒント：`scripts/fixtures/authoring-study/TASK-v1.md`と明確化後の`TASK.md`。
- 初回の独立試用：`STUDY-v1.md`、`solution-v1.patch`、`verify-v1.tsx`。
- 仕様明確化後：`STUDY-v2.md`、`solution-v2.patch`、`verify-v2.tsx`。同じAIによる改訂であり、二人目の独立評価ではない。
- 保守者側の期待値：`contract.tsx`、`contract-v2.tsx`。提出コード自身から正解を生成していない。
- starterは`examples/expenses-workers/domain.ts`と`application.tsx`。開始時SHA256を`starter-hashes.json`へ固定し、変更後は黙って適用しない。

```sh
npm run prepare:authoring:study
npm run test:authoring:study -- --v1
npm run test:authoring:study
```

prepareは新しい隔離ディレクトリだけにstarterと資料を配置する。verifyは固定の解答patchを適用してnpm alpha.8をインストールし、TS6/7・宣言生成・宣言経由の利用・独立した期待値で再実行する。これは当初のAI試用を自動的にもう一度行うコマンドではなく、提出物の再現検査である。新しい試用者へは解答patch・保守者契約を渡さずTASKとprepare出力だけを渡す。

## 固定した課題と結果

| 課題 | 実行による確認 |
| --- | --- |
| 取り下げ追加 | 本人のsubmitted/manager-approvedだけ成功。入力と以前状態のsnapshotが独立。終端状態の再操作は拒否 |
| 承認方針変更 | propsで閾値50000。49999/50000/50001を独立に検査し、申請後の設定変更で保存済みfinanceゲートを消さない |
| Contextの範囲 | 同じ業務部品を別Repository・別Actorへ構成し、同じ要求IDでも並行要求の保存先・操作者を混ぜない |
| 型と実行の区別 | 成功/エラー/入力推論、ID混同・入力型の拒否。認可を抜いた型が通る変異を実行契約で拒否 |
| 実行契約 | 業務失敗時の保存停止、保存失敗時の配送停止、イベント、receipt再送、入力不一致、内部trace |

TS6/7で初回・改訂後の両提出物が成功。全量DB契約はこのメモリ試用では証明せず、別途公開alpha.8のwithdrawal consumerでworkerd/D1・ロールバック・通知障害・競合・再送・再接続回復を確認した。初回の型注釈は取り下げRuleのResult型が一箇所。保存・イベント・replayの新しい手書き接続は不要だったが、domain関数のimport、Operationのexecute、登録表entryの3接続は残った。API追加数や行数は使いやすさの指標にしていない。

## 見つかった不便と実際の修正

1. **資料のコピーでコードが消えた。** 初回のコピーMarkdownには`<!-- lesson:... -->`が残り、変更コードが表示されなかった。サイトでは展開されていたが、試用パックへコピーすると教材として不完全だった。`website/content-source.mjs`へ同じ取込処理を切り出し、サイトとprepareの両方で展開する。修正後パックでソース本文の存在とmarker消失を検査した。改訂試用者もコードを読めたと報告した。
2. **課題の業務仕様が曖昧。** 初回はsnapshot名を選び、空理由をReasonRequiredとした。初回TASKはフィールド名と必須性を指定していなかったため、SDKの失敗と判定しない。v2でprevious・任意理由・previousの状態制約を固定した。改訂ではdomainだけ変更し、Operationの接続は変更不要だった。別の仕様で同じ正解と扱わないよう版を分けた。
3. **Receiptの場所が探しにくい。** 試用者はreceipt.d.tsを探し、公開indexからreplay.d.tsへたどった。Operation ReferenceへReceiptとExecutionのimport元・役割・直接の説明リンクを追加した。全export表からも契約へ到達できる。
4. **試験コードのTypeScript絞り込み。** await後もオブジェクトの状態が以前の型へ絞られる診断が出た。独立したread()で状態を再取得し、アサーションなしで解消した。SDK固有の欠陥やAPI不足として新しい概念は追加していない。

## 評価の限界と検査側の修正

初回資料の取込欠落があり、初見の教材だけでの容易さは未証明。starterには既に共有Hookと登録表adapterがあるため、それらをゼロから書く容易さも未評価。追加の人間評価は協力者不在で未実施。

保守者側の初期oracleには、TASKにないsnapshot名と狭いエラー型を期待していた問題があり、実装の違いを接続不備と混同しないよう共通契約を修正した。さらに、作業ディレクトリを誤ったtsx起動、ReplayTraceと業務traceの参照先、テスト自身の型診断を修正した。途中失敗ログは`artifacts/issues-9-13/`へ保持し、SDKの不具合件数には数えない。

保守者検査を初回後の提出ディレクトリへ置いたため、改訂中のtsconfigの対象へ入り、改訂試用者が診断を見た。内容は読まず提出3ファイルだけへ分離して再検査した旨を記録している。最終の再現runnerは新しい隔離ディレクトリで保守者検査を実行し、独立試用そのものとは分ける。完璧に盲検化した評価とは称しない。

独立AIの解答patchは試用の再現fixtureで、本番の業務変更ではない。外部の通知受信Schemaやイベントのプロトコル版まで同時移行した証拠には使わない。実DBのwithdrawal consumerは別の完成実装であり、同じ提出物をD1へ配備したとは扱わない。

今後の新規評価では完成パックを先に検査し、試用者の作業ディレクトリへoracleを置かず、提出後にコピーして検証する。人間評価ができれば同じ仕様・許可資料で別記録を追加する。

今回、SDK本体を変更する必要は見つからなかった。以前の[通常Hookへの簡素化](expense-authoring-pilot.md)を維持し、今回見つかった説明と試用手順の不便を直した。npm公開・push・本番DB変更は行っていない。
