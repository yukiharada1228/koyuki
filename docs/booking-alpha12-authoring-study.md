# 公開alpha.12：props・Context・Hooksの別AI試用

予約のキャンセル期限をpropsで変える構成を、参照解答を渡さない別AIが公開npm版から組み立てました。結果は、追加SDK APIなしで成立しました。人間のReact経験者による評価は未実施です。

## 既存機能と今回の課題

既存の`booking-alpha11-study/app.tsx`には、すでに`cancellationHours`のprops、Context、カスタムHook、再レンダー対応がありました。今回それを新機能として重複実装せず、組み立てを空にした別プロジェクトで再構成してもらいました。

渡したものは公開`koyuki@0.1.0-alpha.12`、React、利用者向け文書snapshot、既存の純粋業務関数・モデル・SQLite adapter・use case・HTTP呼出し元です。型付き操作三つ、BookingService、startServiceの呼出し契約と保存後配送の仕様は課題に明示しています。永続化をゼロから発見する試験や、ドキュメントだけから業務全体を作る試験ではありません。

別workerは会話履歴を渡さない`fork_turns: none`で起動しました。元リポジトリ、履歴、SDK実装JS、参照解答、保守者の判定は閲覧対象外としました。公開d.tsは許可しています。これは手順上の情報制限で、OSによる隔離でも統計的な独立性の証明でもありません。

## 提出物と結果

提出はReactのcreateContext/useContextを使うカスタムHookとJSX登録です。propsからpolicyを検証し、供給済みuse caseへ渡します。業務関数、Repository、保存・receipt・outboxの実装は変更していません。操作名は各宣言に一回だけ書き、同じオブジェクトを登録・executeへ渡します。

- 必須の型記述：操作宣言のInput/Output、ServiceProps、nullable Context、Hookの関数戻り値。
- 残る接続：Contextの欠落検査、use caseの構成、成功後の配送、三つのJSX登録、rootの開始・終了。
- any、型アサーション、Effect固有型、新しい保存・再送ランナーは追加していません。
- useMemoを使わずレンダー時に軽量な宣言を作り直す実装でした。今回の検査ではprops更新と分離を維持できました。性能一般の評価はしていません。

参加者のTypeScript 6/7検査と自作4テストは成功しました。初回テストではcommittedとreplayedの結果全体を比較して失敗し、業務値と実行種別を別々に確認するようテストを修正しました。アプリ実装の変更はありません。

保守者側は、回答以外の供給ファイル・lockfileのhash、凍結した判定を照合した後、別ディレクトリへ回答をコピーして検査しました。TypeScript 6.0.3/7.0.2、宣言生成、生成宣言からの利用、開発/本番の各20契約テストはすべて成功しました。既存16件に次の4件を加えています。

- render・再render時の業務I/O禁止、期限ちょうどの許可と1ms内側の拒否。
- 成功済みreceiptはpolicyを厳しくした後も再送でき、二重保存・架空のattemptを作らない。
- 並行する二つのrootでpolicy・操作者・保存先を分離する。
- commit済みprops変更後の操作が新しい操作者・Repository・clockを使う。

既存16件には保存失敗時の配送停止、通知失敗後の成功保持、CAS、同時重複、入力不一致、receipt失敗時のrollback、DB再接続後の回復、trace/capture、入力・IDの型検査が含まれます。初期render失敗時のunmountは提出コードで確認し、参加者の拒否テストは成功していますが、root spyで解放を直接観測した検査ではありません。

判定設備のpositive controlは既存解答で成功し、期限を常に24時間へ固定するnegative controlは追加検査で拒否しました。参加者に合わせて判定を緩めていません。再現用の新規環境でも同じpositive controlの判定を実行しています。

## 準備の失敗と評価の限界

初期環境でmain.tsxが参照するtest-support.tsをコピーし忘れ、参加者の最初の両型検査が失敗しました。元のヘルパーを変更せず補い、manifestへ修正時刻とhashを追記しました。これはAPIや参加者の失敗と数えていません。準備コマンドも修正しました。

保守者の追加検査起動時にも作業ディレクトリの指定ミスがあり、正しい環境で再実行しています。これらの準備失敗は、参加者の初回成功率へ混ぜません。参加者の最初の二つの資料閲覧はログ初期化前で、後から記載された記録です。正確な開始時刻・所要時間は評価しません。

別AIは最終報告時に利用上限で停止しましたが、app.tsx、STUDY.md、commands.jsonlと検査結果は保存済みでした。保守者はそれらを回収して判定しました。停止後に回答を書き直していません。今回の成功から、人間一般の自然さ、全並行interleaving、実ブラウザ、Workers、本番DBの保証は導きません。

## 改善した資料

参加者が読んだsnapshotは凍結したまま、現在のLearn/Referenceに残っていた未公開表記を修正しました。保存・再送教材には、committed/replayed、業務値、保存回数、attempt:nullを分けて検査する説明を追加しました。試用後の資料を「参加者が読んだ改善版」とは扱いません。SDKコード変更はありません。

## 再現と証拠

```sh
node scripts/prepare-booking-authoring-study.mjs
# 出力されたprojectだけを参加者へ渡す。maintainer-controlは渡さない。
# 提出後、出力された証拠ディレクトリを指定する。
node scripts/assess-booking-authoring-study.mjs artifacts/booking-authoring-alpha12-XXXXXX
```

Node 26以降とnpmへの接続が必要です。準備は公開版をインストールして文書・課題・既存core・判定を凍結します。判定は供給物の変更を検出し、別ディレクトリで実行します。SDKや本番DBの変更、公開、pushは行いません。

今回の証拠はローカルの`artifacts/booking-authoring-alpha12-QyHbQk/`です。manifest.json、project/STUDY.md・commands.jsonl・app.tsx、positive-control.log、positive-props.log、negative-props.log、assessment-S91SrI/assessment.jsonと各コンパイラーの生ログを保持しています。これらはGit/npmへ含まれないため、clone後は上記コマンドで新しい証拠を作成してください。

## 今回実行した検査と変更状態

- `npm run check`、全641テスト、`npm run docs:check`（86テスト）、掲載コードのTS6/7・宣言・開発/本番検証が成功。
- 公開版の別プロジェクト判定はTS6/7それぞれ20件×開発/本番、参加者の自作4件の再実行も成功。
- 準備コマンドを新しいディレクトリで実行し、空の解答は拒否、既存解答のpositive controlは成功。
- 新規スクリプトの構文検査、追加ファイルを含む空白差分検査が成功。

今回SDK・公開API・依存・版番号は変更していません。実ブラウザ、workerd/D1、本番環境、GitHub CIは今回再実行していません。修正は試用設備と文書の本文に限られます。試用完了時点ではnpm公開・GitHub pushを行わず、変更を未コミットで保持しました。後続の反映状況はGit履歴で確認できます。

その後の[管理者の期限例外](booking-admin-policy.md)は保守者による別の仕様変更です。過去の回答・判定を変更しないよう、準備コマンドは業務ソースを当時のコミットへ固定しています。再現にはそのGit履歴が必要です。
