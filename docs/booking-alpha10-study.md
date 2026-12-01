# 公開alpha.10で予約業務を実装した評価

これは実装履歴を知る保守者AIによる利用評価です。人間のReact経験者や、初見の別AIの試用ではありません。Koyuki本体は変更せず、npmの `koyuki@0.1.0-alpha.10` だけを使いました。既存のキャンセル例とSQLite/receipt/outboxの考え方を参考にしていますが、作成・変更・期限ポリシー・三操作共通Hook・公開版専用の独立環境は今回の追加です。

## 実行する

実際に使用した独立プロジェクト：`/Users/yukiharada/dev/koyuki-booking-alpha10-study`。

```sh
cd /Users/yukiharada/dev/koyuki-booking-alpha10-study
npm ci
npm run check
npm run check:ts6
npm test
npm run verify
npm start
# 対話用のローカルHTTP API
npm run serve
```

リポジトリから新しい場所へ再現する場合：

```sh
node scripts/test-booking-alpha10-study.mjs --prepare /unused/booking-study
cd /unused/booking-study
npm ci
npm run verify
```

保守者の自動検証は `node scripts/test-booking-alpha10-study.mjs --verify`。既存のローカルtarballを使う `test:react:bookings` とは別です。新規consumerへ公開npm版をインストールします。ソース相対import、paths、npm link、ローカルtarballはありません。[パックのREADME](../scripts/fixtures/booking-alpha10-study/README.md)にHTTP要求・認証・制約があります。

依存は [package.json](../scripts/fixtures/booking-alpha10-study/package.json)、解決先とintegrityは [lockfile](../scripts/fixtures/booking-alpha10-study/package-lock.json) に固定しました。React 19.3.1、Valibot 1.5.0、TypeScript 7.0.2/6.0.3を使用します。`verify.mjs` はインストールされたKoyukiの公開exportsとバージョン・解決先も記録します。Node.js 26以上が必要です。

## 実装と責務

- [model.ts](../scripts/fixtures/booking-alpha10-study/model.ts)：BookingIdとActorIdを別のbrandにし、unknownをValibotで検証して生成します。操作別入力はタグ付きUnion。状態名・エラー名を一律にbrand化しません。
- [domain.ts](../scripts/fixtures/booking-alpha10-study/domain.ts)：通常の純粋関数 authorize/validate/evolve とWorkflow。取得・保存・Reactへの依存はありません。入力を変更せず新しい状態を返します。
- [app.tsx](../scripts/fixtures/booking-alpha10-study/app.tsx)：Context・props・useMemo・カスタムHookで共通依存とポリシーを構成し、三つの操作宣言をJSXとexecuteで共有します。
- [use-case.ts](../scripts/fixtures/booking-alpha10-study/use-case.ts)：公開Processで取得→計算→保存を接続し、withReplayへ明示的なreceipt境界を渡します。独自の実行ループはありません。
- [repository.ts](../scripts/fixtures/booking-alpha10-study/repository.ts)：SQLiteがCASと予約・receipt・outboxの原子的コミットを担当します。配送は少なくとも一回です。
- [http.tsx](../scripts/fixtures/booking-alpha10-study/http.tsx)：認証されたactorと検証済みの入力を別に供給します。HTTPのswitchは操作入力Unionを絞り込むもので、登録名を文字列で再入力するdispatchではありません。

作成は未存在→booked v1、変更はbooked vN→booked vN+1、キャンセルはbooked vN→cancelled vN+1です。他人の変更・キャンセル、変更済みversion、キャンセル済み状態、過去の予約時刻、期限超過を拒否します。作成のownerは操作者から決まり、HTTP本文のactorは採用しません。

## 今回の検証

[domain.test.ts](../scripts/fixtures/booking-alpha10-study/domain.test.ts)、[contracts.test.tsx](../scripts/fixtures/booking-alpha10-study/contracts.test.tsx)、[capture-boundary.test.ts](../scripts/fixtures/booking-alpha10-study/capture-boundary.test.ts) の16テストを、TS6/7それぞれのコンパイル済みJavaScriptでdevelopment/productionの両方で実行しました。16×4は同じ16契約の再実行であり、64種類の独立した仕様ではありません。

| 要件 | 証拠・確認範囲 |
|---|---|
| 作成・変更・キャンセルと一回だけの保存 | 三操作でcommits=3、receipt=3、通知=3。各再送はreplayedで保存呼出し増加なし |
| 業務失敗で保存・後続停止 | 不正時刻・Forbidden・期限超過、saveAttempts・commit・通知数を確認 |
| CAS競合 | 同じSQLiteファイルの二つの接続、異なるrequestIdの変更を並行実行し、一方成功・一方Conflict |
| 再送と入力不一致 | 三操作の再送、作成の全変更フィールド・操作種別・変更title・cancel versionの不一致を拒否 |
| 同時重複 | 同じ作成要求を同時実行し、commitとreceiptは一回 |
| receipt失敗とrollback | 予約更新後のreceipt書込みで実SQLエラーを注入。作成行、変更内容、receipt、outboxを検査 |
| 保存失敗・通知失敗 | 保存失敗ではoutbox/通知なし。通知失敗でもcommittedを保持し、pending outboxを残す |
| コミット応答不明・DB再接続 | コミット後にStorageUnavailableを返しreceiptで回復。close/reopen後も保存せず再送し通知を回復 |
| 通知ack失敗 | 同じevent.idを再配送し、受信側の重複排除が必要なことを確認 |
| 並行要求の分離 | 同じrootの二入力、別actor/別DBのroot、同一DBを使う別actorの認可を確認 |
| trace・capture | 失敗したvalidate-bookingを内部traceと選択値で特定。純粋計算は一回のinspectで実行 |
| 型境界 | BookingId/ActorId、誤った操作入力、未検証string、異なる返却型のJSX handler、不正な関数接続を@ts-expect-errorで検査 |
| 宣言ファイルの利用 | .d.tsだけをコピーしたconsumerで、成功型・入力型と不正ID/操作/propsの拒否をTS6/7で確認 |
| HTTP | 実loopback HTTPで認証拒否、不正本文、actor偽装無視、三操作、Forbiddenを確認 |

生成宣言の検査にskipLibCheckはありません。業務コードにany・無検証の型アサーションはありません。`as const`は判別子・テスト用のリテラル保持に限定しています。DBからのJSONもunknownから検査します。

テスト設備の初回rootDir指定漏れ・CLI config指定ミスは修正し、元の失敗ログと誤出力は `evidence/first-failed-emit/` 等へ保管しました。アプリ本体の不具合や利用者による型注釈負担とは区別します。

証拠は独立プロジェクトの `evidence/latest-validation.txt` が指すresult.json・各compiler/modeログと、リポジトリ側 `artifacts/booking-alpha10-study/`、`artifacts/booking-alpha10-consumer-*/` にあります。これらのartifactはGit・npm・利用者向けサイトには含まれません。

## 書き心地の具体的な評価

| 操作 | 手書きの接続・型 | 共有できた部分 | 仕様変更時 |
|---|---|---|---|
| 作成 | app.tsxのcreation宣言、JSX一行、HTTP Unionのcase、入力schema | 全操作共通useBookingHandler、保存・再送・配送 | 入力項目追加はmodel/domain/repositoryの実際の契約変更。接続を三重に複製しない |
| 変更 | changeの明示的な入力・Promise<BookingReport>、JSX一行、HTTP case | 同じHookとProcess、CAS・receipt | 変更可能項目・指紋の範囲は業務/永続化判断として明示 |
| キャンセル | cancellation宣言、JSX一行、HTTP case | Context/Hook/Repository/trace設定 | cancellationHoursをpropsで変更。Workflow関数の編集・接続の複製なし |

具体的な接続位置は、app.tsxのcreation/change/cancellation宣言（7〜9行）、共通Hook（10〜21行）、JSX登録（24行）、use-case.tsのcaptureとProcess/Replay接続（6〜29行）、http.tsxのdispatch関数（7〜9行）です。

`defineServerOperation<Input, Promise<BookingReport>>` の型引数、Contextの依存型、Loaded、ServiceProps、永続化portは残ります。宣言名は各一箇所で、同じオブジェクトをJSX・executeで参照します。HTTPの操作タグとイベントtypeは安定した業務プロトコルとして残し、traceの表示名とは区別します。

必要な取得値・保存先・再送可能な失敗分類・通知先は、フレームワークが自動推測しません。この業務判断まで「消すべき接続」と評価していません。props変更で期限を73→24時間へ変える試験では、同じ予約・同じ要求が拒否から成功へ変わり、ドメイン実装はそのままです。

初回実装で捕捉できなかった内部captureと、同時outbox配送の重複通知は元ログに残しています。後者は少なくとも一回配送の契約で、Koyukiの不具合とは判定しません。通知先でevent.idを使うことを例と説明に明記しました。

## alpha.11の課題（最大二件）

### P1：公開版READMEと導入導線を実際の公開状態へ合わせる

分類：サンプル・説明の改善。公開npm版READMEは「この開発版は未公開」と記載し、ローカルtarballを作る導線とリポジトリ相対リンクが中心です。再現は `npm install koyuki@0.1.0-alpha.10` 後の `node_modules/koyuki/README.md`。今回の試用では公開npmインストール自体は成功しました。

期待：公開済みalphaの状態、npmから始める最小例、Reactの必要依存、動作Node版、Webで開けるドキュメントへのリンクを示す。ソース改変者向けtarball検査は別に説明する。

現在の回避：この試用パックの固定manifestとREADMEを利用。影響：最初の導入時に未公開APIと誤認し、不要なcheckout/buildへ誘導される。本体の動作不良ではありません。今回、公開済みREADMEは書き換えていません。

### P2：再送・入れ子処理のcapture契約を明示し、接続の負担を減らす

分類：公開型・観測契約の改善候補。再現はcapture-boundary.test.ts。Workflow.inspectではinner-ruleを選択できますが、Process.effectで内側Processを包むとtraceにはinner-ruleが残り、外側captureのobservationsには残りません。withReplay.runDetailedにはcapture引数もありません。期待する「一回の実行で内部ルールまで選択」という利用側の要望と、現在の境界の差です。既存仕様違反と断定していません。

期待：公開APIで一回指定したcaptureをどこまで伝播するか定め、再送で未実行なら選択値なし、実行なら内部ルールの選択値を型付きで取得できる形を検討する。具体的な追加APIはこの評価で実装しない。

現在の回避：use-case.tsで要求ごとのselected/captureを作り、純粋Workflow.inspectを一回だけ呼ぶ詳細adapterと、Process.runDetailedへの橋渡しを用意する。影響：業務の追加時よりも、観測・再送の組合せを標準化する際の概念負担が大きい。Runtimeの再実装や二重実行で解決しない。

## アプリ側で解決したこと・残る制約

IDは既存のValibot brand/parserで解決し、新しいKoyuki helperは不要でした。三操作の重複設定は普通のCommand UnionとカスタムHookで共通化しました。型引数やJSX登録が残ることだけを理由に新APIを追加していません。

室数・時間帯重複・複数予約間の整合性、永続的な配送先dedup、実認証、クラッシュした別OSプロセス、ネットワーク分断、分散DBの検証は未実施です。DB再接続は同じテストプロセス内でclose/reopenします。deadline用clockは注入可能です。実DB検証は今回作ったローカルSQLiteだけで、既存DBには触れていません。Workers・実ブラウザUIの新規検証はこのバックエンド試用の対象外です。既存検査はnpm run checkを再実行し成功しました。本体を変更していないため、全630テスト・旧ローカルtarball予約検証・ドキュメント全ブラウザ検査・リモートCIは今回再実行していません。

Koyuki本体の修正、npm公開、GitHub push、本番デプロイは行っていません。新しい試用パック・検証スクリプト・この評価文書は未コミットです。
