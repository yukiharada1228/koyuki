# 共通の業務宣言

これらは接続をまとめるための選択肢です。一つの操作のために全部を重ねる必要はありません。まず[Workflow](/reference/workflow)と[Reactの操作ハンドラー](/reference/react-server)で組み立て、同じ取得・保存や要求情報の接続が繰り返される場合に選びます。

- 検証と遷移を宣言する：`step`・`defineTransition`・`transition`。
- 一つの取得・判断・保存をつなぐ：`defineCommand`。
- 共通の取得・保存へ遷移を差し替える：`defineTarget`。
- 保存へ要求情報も渡す：`defineRequestTarget`・`defineUseCase`。
- 複数操作の保存方針をまとめる：`defineUseCaseGroup`・`business`。

## step・transition・defineTransition

step(name, rule)は同期の業務関数に診断名を付けます。transition({ validate, require, evolve })は名前付きStepを順に実行するWorkflowを返します。validateの成功値をrequireの各Stepへ渡し、最後の成功値をevolveへ渡します。各段階で型を変換でき、隣接する入出力が接続できなければ型検査で拒否します。errでは後続を呼びません。

通常の関数で同じ構成を宣言する場合はdefineTransitionを使います。requireは省略でき、診断名はvalidate・require:1などの位置・evolveから付きます。名前付きStepも渡せます。戻り値はtransitionやTarget.onに渡す定義であり、宣言だけでは業務を実行しません。

validateとrequireは非同期の取得APIではありません。どちらも同期の業務判断を接続する役割で、必要な情報は外側のloadやProcessから供給します。任意の関数からDBの取得順序を推測する機能ではありません。

### 純粋な遷移を作る

次の例は、既存の金額検証と業務型を再利用します。`withInput`で検証前の操作者情報を残し、検証済みの金額とともに遷移へ渡します。`submissionDecision.run(input)`はReactもI/Oも使いません。

三ファイルを同じディレクトリへ置きます。金額検証は[Resultの例](/reference/result)、共有の業務型とportsは[取得・判断・保存の例](/reference/pipelines)で使った元ソースです。

`declaration-rules-reference.ts`：検証と遷移。

<!-- example:declaration-rules-reference -->

## withInput(rule)

成功値を{ input, value }の組に包み、次の関数へ元の入力と判断結果を渡せるようにします。errはそのまま伝播します。組の外側だけをfreezeし、元の入力や業務データをcloneしたりdeep freezeしたりしません。

## defineCommand(definition)

operation・load・decide・saveをまとめ、Actionとmutationを返します。decideには同期Workflowを渡します。loadNameを省略するとoperation:loadの診断名を使います。runとrunDetailedの取得・失敗停止・保存の契約はdefineActionと同じです。返されたmutationのprepareを使う場合は、取得を経ない純粋な業務入力を渡します。

## defineTarget・defineRequestTarget

共通のoperation・load・saveを束縛し、on(transitionDefinition)で業務遷移を接続します。defineTargetのsaveは遷移の成功値を受け取ります。

要求の情報も保存時に必要ならdefineRequestTargetを使います。save(change, execution)のexecutionはoperationとその実行のrequestを持ちます。共有の「最後に受け取った入力」を使う方法を避け、要求ごとの接続を保持します。こちらは要求を経ないmutationの入口を公開しません。入力のsnapshotが必要な再送境界はwithReplayで明示します。

### 同じルールを接続する

次の四関数は同じ操作の代替実装です。順に実行する層ではありません。最初の二つは保存する値だけを渡し、後の二つは保存へ`RequestExecution`も渡します。`DeclarationPorts`はこの例のアプリ側の型であり、Koyukiの新しいAPIではありません。

`declaration-targets-reference.ts`：同じルールとadapterを使う四つの選択肢。

<!-- example:declaration-targets-reference -->

型を持つ`load`と`save`を`boundSubmission`で先に構成してから、宣言へ渡します。この型引数の多い入口では、generic呼出しの文脈で直接bindすると推論がunknownへ落ちる場合があります。既に型を持つmethodを通常のTypeScript関数で先に束縛し、同じ型を持つwrapper関数を操作ごとに書き直しません。adapterが`this`を使う場合も受け手を保ちます。名前・業務関数・保存境界を使い回しても、構成時にI/Oは始まりません。実行時の失敗停止と保存回数を、同じ期待値で検査しています。この最小例はreceiptや認証を実装していません。

## defineUseCase・defineUseCaseGroup

defineUseCaseはload・transition・要求付きsaveを一つの定義にまとめます。replayを宣言するとwithReplayへ接続し、saveはExecutionを返す必要があります。replayの有無によりrunDetailedの戻り値がActionReportかReplayReportになるので、設定も型で区別してください。

defineUseCaseGroupはoperation(name)・save・任意のreplayを共通化し、on(name, { load, transition })で操作を追加します。取得は操作ごとに宣言するため、ある操作だけが必要な入力を失いません。保存と照会のGroupExecutionは、業務上のname・永続的なoperation・その実行のrequestを持ちます。

グループのresolveAfterへ文字列配列を渡す場合は、エラーオブジェクトのkindと照合します。err('Conflict')のような文字列エラーには判定関数を渡してください。業務エラー名だけで再試行や安全性が成立するわけではありません。

## business(definition)

name・load・save・operationsから、型付きの呼び出し関数を持つオブジェクトを作ります。operationsの各項目には関数・Step・Workflowの列を指定できます。操作ごとに取得を変える場合は{ load, run }の形を使います。返された操作は直接呼び出せるほか、run・runDetailedも持ちます。ReactのHookから同じ業務定義を再利用できます。

空の関数列や曖昧な宣言、Symbolやaccessorを使う操作表は構成時に拒否します。operations.thenはPromiseとの取り違えを避けるため予約されています。ReactコンポーネントやHooksをこの関数列へ渡すAPIではありません。

### グループと操作表を選ぶ

次も同じ保存方針を使う二つの選択肢です。グループは`on`で操作を追加し、`business`は操作表から呼出し関数を得ます。ここでは比較のため一操作に絞っています。実際の複数操作では、それぞれの安定IDを明示して衝突を避けます。

`declaration-groups-reference.ts`：グループと操作表。

<!-- example:declaration-groups-reference -->

`groupedSubmission(ports).run(request)`または`submissionBusiness(ports).submit(request)`で呼びます。React部品ではHookで依存を得て構成し、返したハンドラーから明示的に実行します。HooksやJSXを関数列の中へ入れるAPIではありません。これらの比較例をすべて同時実行すると同じ要求を複数回保存するため、使う入口を一つ選びます。

## 永続操作IDの構成時検査

businessとdefineUseCaseGroupのoperation(name)は、同じ名前について一度だけ解決します。同じ業務オブジェクト/グループの異なる名前へ同一IDを割り当てるとDuplicateOperationId、空白だけ・前後の空白を持つIDはInvalidOperationIdのTypeErrorです。業務のload・save・receipt照会を呼ぶ前に拒否します。

IDをSymbolや自動採番へ置き換えるのではなく、再起動後も同じ意味の文字列を宣言します。businessの既定はnameと操作キーを連結した名前なので、長期保存する識別子として使う場合は名前変更とデータ移行を合わせて設計してください。検査の範囲は同じ業務オブジェクト/グループです。別々のグループのnamespaceや、DB全体での一意性はアプリケーションが所有します。ステップの診断名へこのID規則を一律には適用しません。

## 利用例への導線

JSX・Context・カスタムHooksによる共通化は[経費の三操作](/learn/expense-workflow)を参照してください。これらの関数列へHooksを渡すのではなく、Reactの操作ハンドラーから業務宣言を呼びます。取得・保存の基本は[defineAction](/reference/pipelines/defineAction)と[bindMutation](/reference/pipelines/bindMutation)です。

## 正確な宣言

<!-- api:signatures -->
