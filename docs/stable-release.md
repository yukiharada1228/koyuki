# 安定版の公開条件

現在は1.0.0-rc.1を公開・配布検証した段階であり、以下は初回1.0.0を出すための条件です。サンプルの機能数やテスト件数だけでは判定しません。alpha.13を公開し、公開tarballで型・宣言・実行・Workersの検証を完了しました。[公開結果](release-alpha13.md)を参照してください。安定版1.0.0への昇格は行っていません。

RCの変更履歴・対応環境・移行と公開配布検証は[RCの記録](release-1.0.0-rc.1.md)へまとめます。

## 公開範囲と互換性

1.0.0以降に維持する具体的な意味、利用側の責任、破壊的変更の判断と試験の対応は[1.xの契約](api-contracts.md)に定めます。以下の公開ゲートと合わせて使います。

公開入口はpackage.jsonのexportsにあるkoyuki、koyuki/core、koyuki/react-server、koyuki/testingの四つです。正確な名前・宣言は[API inventory](../website/api-inventory.json)と各Referenceを基準にします。distの内部ファイルやtoEffect等の非公開実装、artifact、サンプルadapterを安定APIへ含めません。既存の公開関数を、React用の新しい入口に寄せるためだけに削除しません。

1.0.0以降は、公開入口・入力/成功/エラー型・失敗停止・実行回数・例外・再送・観測の契約に破壊的変更があればmajorとします。型だけの変更でも、正しく型付けされた既存コードを拒否するなら互換性の影響を説明します。今回の操作宣言のような不正な接続を拒否する修正も「実行時が同じだから互換」とは扱わず、影響・移行例を記録します。

追加はminor、互換な修正はpatchを基本とし、公開前にAPI inventoryの差分と配布consumerを確認します。移行を必要とする削除は、非推奨化・代替・移行方法を先に示します。永続イベント名・操作名・receipt/outboxのIDは、自動採番やSymbolへ置き換えません。利用者が管理する業務ID形式の変更は、データ移行も必要です。

現在のalphaにはこの1.x互換保証を遡及しません。alphaタグをalpha.13へ更新しました。latestタグは変更していません。

## 第一版の対応範囲

| 対象 | 方針・検査 |
| --- | --- |
| TypeScript | strictで6.0.3/7.0.2、配布物からの型検査・宣言生成・生成宣言consumer。any/型アサーションで不整合を隠さない |
| React | peerは^19.3.0、reconcilerは0.34.0。最低版19.3.0と確認済み19.3.1を開発/本番で検査。将来のReact版との互換性は検査なしで断定しない |
| Effect | 配布manifestで4.1.7を固定。更新時に再送・例外・観測・並行要求の契約を再検査 |
| Node | 初回の検証対象はNode 26。ESMの公開importを使用。Node 22/24・Bun・Deno・CommonJSを未検査のまま対応済みと表示しない |
| Workers | 固定したローカルworkerd・Workers専用型、no_nodejs_compatとno_nodejs_compat_v2の両方を指定。DOM型追加やskipLibCheckで隠さない。node_compat_v2有効時の既知問題は非対応として明示 |
| ブラウザ | ドキュメントサイトの実ブラウザ回帰と、SDK自体のブラウザ実行を区別。第一版で任意のブラウザ実行環境まで一律保証しない |

React経験者が普通の関数・props・Context・Hooks・JSXで構成し、業務関数をReact/DBなしでテストできることを保ちます。Stateの永続化、React Server Components/DOM renderer、長時間ジョブの永続スケジューラーは対象外です。

## 公開前のゲート

| 条件 | 合格と判断する証拠 | 現在の扱い |
| --- | --- | --- |
| APIの棚卸しと説明 | 四入口の全exportにReferenceとinventoryの対応があり、変更が説明されている | inventory検査を継続。名前の存在だけで全意味の検証完了とはしない |
| 型と実行時の接続 | 正常なJSX登録/executeと、ID・入出力・別宣言・重複名の拒否。配布d.tsと生成d.tsでも同じ条件 | 今回、操作宣言の代入の抜けを修正。新規回帰を配布検査に追加 |
| 業務契約 | 正常時一回保存、失敗停止、例外とResultの区別、並行要求分離、保存失敗で配送停止、通知失敗でも保存済み成功保持 | 既存全体・SQLite・Workersの同じ期待値を維持 |
| 永続化・再送 | CAS/receipt/outboxの原子性、同時重複、入力不一致、commit不明、再接続/プロセス再起動、非協調I/O等の保証範囲が明示されている | adapterの条件付き保証。Koyuki単体がDB原子性や外部exactly-onceを保証するとはしない |
| 配布と環境 | 正確な候補SHAで型・全テスト・公開import・React最低版・Workers・サイトのCIが成功 | 今回の実行結果はartifacts/stable-api-review/。旧コミットのCIを新候補の証拠にしない |
| 実用例と説明 | 経費・予約・権限変更・返金で、不要な新API/独自ランナーなしに実装でき、残る型注釈・接続・制約が記録される | 保守者と別AIの評価あり。人間の使いやすさや第三者本番利用は未検証であると表示 |
| 配布の健全性 | MIT/依存・配布内容・公開入口が整合し、内部JS/秘密・不要なfixtureを配布しない | check:packageとnpm packで確認。サイト資産のライセンスとは別の範囲 |
| 安定版への昇格 | 修正を含むRC/alphaを先に公開し、その公開tarballから同じ型/実行/宣言clientを確認。未解決の破壊的API課題がなく、変更履歴と対応範囲が確定 | **公開配布検証は達成**。alpha.13と1.0.0-rc.1で型・実行・宣言client・Workersを確認。1.0.0への昇格は未実施で、自動では行わない。 |

人間の協力者や第三者採用の件数を、今の環境で満たせない形式的な必須ゲートにはしません。ただしAI評価を人間の評価と表示しません。初版の運用実績は限定的であることを公開時にも示します。

## 今回確認・修正したAPI問題

alpha.12のServerOperationDefinitionはComponentの関数型だけからInput/Outputのvarianceが決まっていました。数値入力の宣言をunknown入力へ広げたり、unknown出力の宣言をnumber出力へ狭める代入が型検査を通過しました。executeのNoInferだけでは、その前に作られた不正な別名を防げません。

型専用の非公開unique symbolによる関数型のwitnessを加え、Input/Outputを不変にしました。実行時のSymbol・registry・永続名は追加変更していません。同じInput/Outputの別名、元の宣言のexport、通常の関数・JSX・executeは維持します。未知の型へまとめる代わりに元の宣言を保持し、外部の文字列名には検証を伴うexecuteByNameのunknown境界を使用してください。型アサーションは移行方法にしません。

ソースの型検査に加え、公開importだけの独立consumerでTS6/7・React19.3.0/19.3.1・開発/本番を検査します。そのconsumerから宣言を生成し、別clientでも不正な型の変更を拒否することを検査します。これによりstripInternalや配布時の宣言生成で検査が失われる場合も検出します。

それ以外に今回確認した、同名操作・異なる宣言の取り違え・空/空白の安定名・文字列execute・保存失敗時の配送・観測失敗の分離は、既存検査ですでに防がれていました。不要な新APIや互換aliasは追加していません。inline bindの推論には既知の制約があり、通常の関数でadapterを先に定義する例を維持します。全関数の全組合せの形式検証をしたとは扱いません。

## 実行するコマンド

```sh
npm run check
npm test
npm run check:package
npm run test:react:server
npm run test:react:bookings
node scripts/test-booking-alpha11-study.mjs
npm run test:workers
npm run docs:check
npm run test:docs:examples
npm run test:react:quick-start
# サイト起動後、CIのブラウザ回帰
npm run test:docs:browser
git diff --check
```

CIの既存Checksはこれらを同じ候補SHAで実行します。変更時はnpm run docs:api:update後のinventory差分をレビューし、単に更新して通すだけにしません。今回のinventory変更はServerOperationDefinitionの型制約だけで、export名・入口数は変更していません。

## 判定

核となる開発体験と契約は成立しています。修正版alpha.13と1.0.0-rc.1の公開配布検証は完了しました。次は、この対応範囲と互換性方針で1.0.0へ昇格するかを判断する段階です。今回の依頼の完了と、安定版の公開条件が全部満たされたことは別です。配送worker・新しい業務機能・一般化したイベントDSLを安定版のためだけに追加しません。
