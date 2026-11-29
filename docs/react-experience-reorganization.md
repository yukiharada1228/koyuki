# React経験者向け構成の整理（未公開の作業ツリー）

## 目的と根拠

Koyukiはバックエンド業務のフレームワークのまま。純粋なTypeScriptの状態・Result・Workflowを、関数コンポーネント・props・Context・カスタムHookで組み立て、Effectで実行する。DOM、再描画、reconciliation、useState/useEffectは業務ランタイムに導入していない。

参照を固定：React `edae846a9a17442c00429f2b15375afbfa0376c9`、react.dev `15653c0f9b95d6c4845e614e5bcc94c7ee2128f6`。前者の公開入口とReactContext、後者のページ・サイドバー・コンポーネント・実際のLearn画面を確認した。公開入口と内部実装を分けること、普通の関数とprops、段階的なLearnとReferenceの分離、ヘッダーと左右ナビゲーションを採用した。巨大なmonorepo、可変レンダラーの内部状態、DOM実装やReact公式ブランドは採用しない。

## 書き心地の変更

以前は経費操作の宣言に加えて、JSX登録とHTTP選択表を別々に更新した。現在は普通の`expenseOperations`オブジェクトの一エントリから双方を構成する。

```tsx
const expenseOperations = {
  submit: entry(submission),
  approve: entry(approval),
};
// JSXでは各entry.nodeを並べる。HTTPでは同じ表から操作を選ぶ。
```

`entry`は公開alpha.8でも異なるエラー型の宣言を安全に登録できる、サンプル内の小さな関数。新しいSDK抽象概念ではない。取り下げのパッチはworker.tsの操作表を追加変更する必要がなくなった。業務の意味・順序・入力変換は引き続き明示する。

未公開SDKでは、異なる入力・成功・エラー型の宣言のUnionをOperationに渡せるよう登録関数の型を修正した。登録時には入力を呼び出さず、execute時は個々の宣言の型を維持する。条件付きコンポーネントのnull/false/undefinedと配列を構成として受け、propsの誤りは拒否する。再描画するという意味ではない。新しいAPI名やHookは追加していない。

Providerは最も内側の供給を利用し、欠如は構成時に失敗する。操作者を可変デフォルトへ置かない。既存の要求別スコープとRepository分離を維持し、共有Hookは取得・保存・再送の通常の関数として扱う。

## ファイルの責務

- `src/framework/index.ts`：公開入口。公開サブパスは従来どおり。
- `composition.ts`：JSX、Fragment、Provider、Context、同期Hook評価。authoring.tsから約60行の責務を移した。内部Frameは宣言生成から除外し、WorkersへEffectの内部型を漏らさない。
- `authoring.ts`：業務宣言・登録・Application。`compile-operation.ts`、`operation-runtime.ts`等は既存のEffect変換と実行。
- receipt、transaction、outbox等：業務・永続化契約。EffectだけでDBの原子性を保証するとはしない。
- `src/*.test.*`：振る舞いと型の回帰。`examples/`：利用例。`scripts/fixtures/`：配布物consumer。`website/content/`：利用者向け学習資料。
- `docs/history/reports/`：旧比較レポート16ファイルを内容不変で移動。`report-moves.json`にSHA256を記録。他の監査・設計記録も保持している。

実際の削除は2ファイル23行：重複案内README.txt（20行）と実験用再export runtime.ts（3行）。後者の利用先は直接authoring.tsへ接続した。16レポートの移動やcompositionの抽出を独自ランタイムの削減とは数えない。既存Command/Process等は同じEffect基盤につながり、用途と試験が残るので削除していない。棚卸しの旧JSONも成果物に保存した。

## ドキュメントサイト

`npm run docs:dev` → http://127.0.0.1:4173。12ページ。Learn、Reference、Examples、移行・制約、検索、現在位置、ページ内目次、前後移動、コピー、テーマ、レスポンシブメニュー、404を実装した。サイトだけが通常のReactを使い、npm本体へ混入しない。追加のmarkedは開発依存のみ。公開alpha.8と未公開の条件付きJSXを区別した。高度な既存APIは隠さず公開入口と配布宣言へ案内するが、全旧APIの独立した解説ページを新設したわけではない。

Quick Startは`website/examples/quickstart.tsx`そのものを表示する。別プロジェクトの公開importで型・宣言・実行を確認する。取り下げ記録は未公開GitHub URLへ飛ばさず、サイト内でダウンロードできる。CIにdocs:checkを追加した。

## reaの実利用と限界

rea-agents 6.10.1の公式手順に従い、配布済みReactのnode_modules/reactを静的解析した。有効な既存結果を再利用し、Node 26.13.1でinspect-analysis-viewのsummaryを再取得した。初回解析のenvironmentはnullなので、初回成功時のNode版は断定しない。既定Node 26.12.0で別のhelp呼び出しが対応版エラーになった記録と区別する。既存NodeをPATHで選んだだけで、無関係なMCPや分析エンジンは導入していない。

解析対象25ファイル、24 JS、176417 bytes、parse failures 0、findings 248。親Evidenceは`ev_e2d15fb01ce160ca1f47ecdfb6004fc519aa48cd78140e717c6e4971a521fab8`、summaryは`ev_83a52b5dd569344b5b4ee2310ddba3c40f8eba113fbbc127cf3c22b6f14a4c6a`。静的CJS/ESM構文の観察であり、bootstrap実行や完全な依存グラフ、動作互換の証明ではない。完全なソース構造は通常のファイル調査、実表示はego-browserで確認した。React互換・完全再現と主張しない。

## 検証

最終結果と実行ログ、ファイル集計は同じディレクトリの`react-experience-validation.json`を参照。全体1,397テスト、関連44配布物契約、型検査、TS6/7の公開import・宣言consumer、SQLite三業務、Workers専用型とstable/current workerd、D1経費・取り下げ・既存版移行、ブラウザ対象VMを実施。実ブラウザでは検索結果・結果なし・Escape、テーマの保存、モバイルメニュー、目次、コピー、前後移動、フォーカス表示、404、横はみ出しを確認した。検索遷移後のフォーカスは実表示で見つけて修正した。

スクリーンショット：`artifacts/react-reference/koyuki-home-desktop.png`、`koyuki-learn-final.png`、`koyuki-mobile.png`。ソース参照・rea evidence・ログは`artifacts/react-reference/`に保存。AIによる実装・試用評価であり、人間のReact経験者による独立評価は未実施。画素単位のreact.dev複製、全旧APIの詳細ページ化、実Cloudflareへのデプロイは実施していない。

既存の未コミット取り下げconsumerと生成物を保持。未追跡デモ10ファイルは元のSHA256と照合する。コミット・push・npm公開・本番デプロイ・既存実DBへの適用は行わない。
