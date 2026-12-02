# 開発版への移行と制約

基本例は公開alpha.12で検証しています。操作宣言の型修正はalpha.13に含まれます。同じ版番号のcheckoutとnpm配布物を同一視せず、導入したパッケージと変更記録を確認してください。alpha.9以前の独自React風APIとは互換ではありません。

## 1.0.0-rc.1：alpha.13からの移行

RCでは1.xに向けた公開契約・対応環境・変更区分を定めました。alpha.13から業務の実行コード・公開型・依存版・安定名・receipt/outboxの形式は変更していません。パッケージを`koyuki@1.0.0-rc.1`へ更新し、同じ業務関数とReact部品を使います。型アサーションやデータ移行の追加は不要です。

`koyuki@rc`はRC、`koyuki@alpha`はalphaを選びます。タグなしの導入はlatestのため、RCの導入には版またはrcを明示してください。1.0.0安定版の公開とは区別します。[1.xの互換性方針](/reference/contracts#1-xの互換性方針)と[Workersの対応設定](/reference/workers)も確認してください。

## alpha.13：操作宣言の代入

ServerOperationDefinitionのInputとOutputを変更する代入を拒否するよう修正しました。alpha.12では、通常のexecuteで拒否される不正入力を、宣言の型をunknownへ広げた別名から渡せる問題がありました。出力を実際より狭く約束する代入も対象です。同じ型の別名、普通の宣言生成、JSX登録とexecuteは変更しません。元の宣言をexportするか、同じInput/Outputの型を使ってください。実行時の挙動・安定名・保存済みreceiptは変更していません。

## 構成の入口を置き換える

旧版の独自Application・JSX・Contextから、実Reactのrootへ移行します。互換aliasは提供しません。

| 移行対象 | 現行の構成 |
| --- | --- |
| 独自Context・Hooks | `react`のContext・Hooks |
| Koyuki固有のJSX変換 | `jsx: "react-jsx"`と`jsxImportSource: "react"` |
| 構成の評価と操作登録 | `createServerRoot`と`renderAsync` |
| 操作の接続 | `defineServerOperation`をJSX登録・executeで共有 |
| root・操作APIのimport | `koyuki/react-server`から取得（`koyuki`からの再exportは廃止） |
| rootの終了 | `finally`で`unmountAsync` |

これはimport名だけの置換ではありません。Reactが構成と状態の寿命を所有します。rootのcommit後に操作を呼び、開始済み要求の完了待ちはサービス側で管理します。[実行できる例](/learn/react)から小さい操作を一つ移行してください。

## 業務実行をハンドラーへ接続する

現在のrootの`execute`は登録ハンドラーを一度呼び、戻り値をawaitします。取得・保存・再送・内部traceを自動で追加するものではありません。既存のWorkflow・Action・Process・withReplayなど、必要な業務実行をハンドラーから明示的に呼びます。

業務関数は独立したTypeScript関数として維持できます。保存処理をrenderやReact Effectへ移すと、再評価と業務実行の境界が崩れます。通知や再送もReactの再描画で開始しないでください。

## 保存済みのデータを引き継ぐ

保存先のテーブル、CAS、receipt、outboxはRepositoryが所有します。Reactへの移行だけでは、既存データの変換・トランザクション・再送の互換性を保証しません。

永続化に使う操作名・要求ID・イベントIDを不用意に変更しないでください。宣言オブジェクトの同一性は実行中の接続を守るもので、DBに保存する識別子の代わりにはなりません。同じ要求の再送、入力不一致、コミット応答不明からの回復を、利用するadapterで確認します。

## 検証してから切り替える

businessとdefineUseCaseGroupでは、同じグループ内で重複する永続操作ID、空白だけのID、前後に空白が付くIDを構成時に拒否します。operation(name)は名前ごとに一度だけ解決するため、要求や現在時刻でIDを変える用途には使いません。既存の保存IDを自動でtrimする変更ではありません。保存済みreceiptを引き継ぐ意味を確認し、安定名を明示して移行してください。

実Reactのrootでも、同時に有効な操作の重複名をrenderAsyncのcommit後に拒否します。以前はexecute/listOperationsで初めて検出していた構成も、起動時のawait/catchで扱ってください。callback版renderはonErrorへ報告し、成功用のonCommitは呼びません。拒否はcommitのrollbackではないため、正しい構成で再renderするかrootをunmountします。

文字列版のexecuteは削除しました。通常の呼び出しは同じ操作宣言を渡すexecute(operation, input)へ変更します。外部名を扱う必要がある境界だけexecuteByName(name, input)を使い、そのunknown入力とunknown結果を自分で検証してください。互換aliasはなく、操作の安定名や保存済みreceiptのIDを変更する移行ではありません。

ReactのdefineServerOperationとServerOperationも空文字・空白だけ・前後空白の名前を拒否します。以前受け入れていた前後空白の名前は構成エラーになります。自動で名前を正規化したり、保存済みreceiptへ別名を割り当てたりしません。既存データでその名前を使っていた場合は、保存先の移行と再送の扱いを決めてから切り替えます。状態Unionやtraceの表示名へこの規則を一律に適用する変更ではありません。

1. 公開importだけで型検査し、入力・戻り値・業務エラーの推論を確認します。
2. 同名の別宣言と未登録の宣言を拒否することを確認します。
3. 実DBで保存・receipt・outboxの原子性と競合を確認します。
4. 並行要求の操作者・入力が混ざらず、通知失敗で保存済み結果を失わないことを確認します。
5. サービス停止時に受付を止め、開始済み要求を扱ってからrootを終了します。

リポジトリでは配布物のReact root、独立したSQLite/HTTPの予約サービス、教材のTypeScript 6/7に加え、Node互換を両方無効にしたローカルworkerdでReact入口と経費のD1保存・再起動回復を検証しています。利用先のDB・ネットワーク・Cloudflare本番環境を検証した証拠ではありません。

Workersへ移す場合は、[検証済みの設定・型・実行結果と制約](/reference/workers)を確認してください。Node互換v2を残す構成へ結果を拡張しないでください。

react-reconcilerは不安定なAPIで、対応版との組み合わせに検証が必要です。React Server Components、HTML SSR、永続的なReact state、外部通知のexactly-onceは提供しません。[保存と実行の契約](/reference/contracts)も確認してください。
