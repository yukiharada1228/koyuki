# 実行を相関する観測

Issue #2の追加API候補`observeOperation`。現在のnpm 1.0.0には含まれません。

Reactの操作宣言と既存のAction/Process/Replayを接続し、取得・内部ルール・選択された分岐・保存を同じexecutionIdで観測します。実行・失敗停止は既存Effect基盤へ任せ、観測専用の業務ランナーは作りません。既存のEffect span生成も維持します。このイベントは業務向けメタデータの投影であり、OpenTelemetryプロトコルや監査保存の実装ではありません。

宣言オブジェクトのnameは永続操作名、executionIdとspanIdは診断用です。要求ごとのIDはホストが供給します。親子関係と所要時間を含み、値・Actor・業務エラー内容・例外本文は自動収集しません。step名やIDへ秘密情報を埋め込まないことは利用側の責任です。

## 受け入れ根拠

- `tests/execution-observation.test.ts`: 一回だけのload/save、内部ルール・選択分岐、親子ID、同名ステップでもspan IDを区別、結果の同一性、業務失敗とdefect、実行中通知、購読解除、throw/rejectする購読先、並行要求分離、receipt hitで内部実行を捏造しないこと、I/O前の無効ID拒否。
- 既存のWorkflow/Process/Replay観測試験を全体試験で維持し、captureの選択値や例外の契約を変更しない。
- `website/examples/execution-trace-reference.ts`とcheck: 公開importだけで推論・実行を検証。docs配布consumerでTypeScript 7.0.2/6.0.3、宣言生成・生成宣言からの利用、development/productionを確認。
- 現行Workers公開fixtureで新APIを実行。Workers専用型（skipLibCheckなし）、ローカルworkerd、D1の既存契約を維持。証拠: `artifacts/react-workers-package-2WfNR5`。
- 実Chromiumで公開importの例をbrowser bundleへして実行。`artifacts/issue-2-browser/passed.png`。VMだけの成功ではない。

## 制限

任意の関数本体、再包装されたopaqueなrunDetailedの内部、宣言外の外部配送先を推測しません。opaqueなソースでは操作全体のspanのみを出します。購読先の失敗や非同期完了を業務結果へ反映せず、配送保証・flush・監査証跡を提供しません。callback自身が開始したI/Oの中断も購読解除の保証外です。

時刻はperformance.nowに基づくプロセス内の単調時間で、別プロセス間の壁時計比較には使いません。IDはOpenTelemetry ID形式ではありません。同じexecutionIdを並行要求へ再使用しないことはホストの契約です。詳細reportとResultは元の実行から返し、runとrunDetailedを両方呼べば二回実行です。
