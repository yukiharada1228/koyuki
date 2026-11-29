# 固定課題：経費の操作追加・方針・Providerスコープ

対象は npm koyuki@0.1.0-alpha.8。実装者はKoyukiの実装を読まず、配布型とdocs・starterだけを参照する。AIと人間は別々に記録する。

1. `domain.ts`へwithdrawExpenseを追加する。submittedまたはmanager-approvedの本人のみ取り下げ可能。成功は新しい終端状態withdrawn。以前の状態の完全な独立snapshotをpreviousフィールドへ保持し、withdrawnBy、空白をtrimしたwithdrawalReason、単調増加versionを持つ。理由は任意で空文字も許す。previousはsubmittedまたはmanager-approvedだけを型と外部入力Schemaの両方で許す。draft/returned/approved/withdrawnは拒否。入力を破壊しない。
2. `application.tsx`へwithdrawalを追加。既存の保存・イベント・再送のHookを利用し、expenseOperationsへ一度だけ登録する。HTTP選択とJSXの両方が同じ表を使う。workerへ別のswitchを増やさない。
3. propsの承認方針を検証する例を作る。manager-and-financeの閾値50000で49999/50000/50001を検査。申請時のrouteを保存し、後からmanager-onlyへ設定を変えてもfinance承認を飛ばせない。
4. 同じ業務コンポーネントを、別Repositoryと別ActorのProvider範囲で構成し、並行実行で混ざらないことを示す。共有Providerを要求ごとに書き換えない。Applicationを要求ごとに構築してよい。

提出物：domain/applicationの差分、単独実行できる検証、参照資料一覧、使ったヒント、迷った箇所・型注釈・手書き接続・診断の観察ログ。型が通るだけで成功と判定しない。DB永続化の新規実装は不要。CAS/receipt/outboxの実DB契約は保守者が別の固定試験で検証する。

許可資料：starterのdomain.tsとapplication.tsx、コピーされたdocs、npm配布物の公開型。禁止：リポジトリsrc/framework、既存withdrawal change.patch、保守者側の解答・試験、過去の会話。ヒントは上記だけ。追加ヒントが出た場合は必ずログへ記録する。

初回TASK-v1.mdではフィールド名と理由の必須性が曖昧だったため明確化したv2である。v1の初見評価とは分ける。v2の追加ヒントはこの仕様明確化と、取込コメントを展開した教材だけ。
