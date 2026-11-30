# 現行ルートのテンプレート比較

対応表は現在のKoyukiの36ページと404を対象にする。ホーム・Learn・API概要・API詳細・欠落ページの構成をreact.devへ対応付け、共通の見出し・補足・ナビゲーション・コード表示を比較する。react.dev全ルートの画素一致を証明するものではない。参照は実画面と固定ソース`15653c0f9b95d6c4845e614e5bcc94c7ee2128f6`であり、実サイトの配信commitが固定ソースと同じだとは仮定しない。

完了基準は、利用者の回答に従い「Koyuki固有の内容を維持した共通UI・操作の再現」です。全ページの文言・ロゴ・画素差0は求めないものとして、今回の判定を[受け入れ監査](completion-audit.md)へ記録しました。以前のより広い画素比較の未達記録も、事実を変えずに保持します。

## 現在の判定と読む順序

現行manifestは36ページと404である。以下の「16ページ」「388検査」等は当時の変更範囲を残した履歴で、現行の件数ではない。最新の全体回帰・変更後の補完検査・型検査・画像の保存先は[受け入れ条件の現在の検証結果](completion-audit.md#現在の検証結果)へ集約する。異なる変更時点の件数を合算せず、履歴の成功を現在の未コミット変更全体の再実行成功と扱わない。

通常コード・inlineコード・編集用コードの実測と修正は末尾と[参照・検証の記録](react-dev-fidelity.md)にある。編集用は本文の80%（13.6px）/行高24px、上・下18px、行左右12pxとし、長い行は内部スクロールで読む。折り返し用extensionを外し、ページ幅を維持したまま実際に長い行を入力してスクロールできることを確認した。

全体の完了判定は[受け入れ条件](completion-audit.md)へ集約する。各履歴の成功を合算した数字や、対応表だけを完全一致の証拠にはしない。

## 対応する画面

| Koyuki | 比較する構成 | 観測したreact.devの画面 |
| --- | --- | --- |
| `/` | ホーム | `/` |
| `/learn` | Quick Start・学ぶこと・編集課題 | `/learn`、`/learn/passing-props-to-a-component` |
| `/learn/domain` | 説明・コード・見出し | `/learn/passing-data-deeply-with-context` |
| `/learn/react` | 説明・補足・Context | `/learn/passing-data-deeply-with-context` |
| `/learn/expense-workflow` | 段階的な教材 | `/learn/tutorial-tic-tac-toe` |
| `/learn/persistence` | 説明・境界の注意 | `/learn/passing-data-deeply-with-context` |
| `/reference` | Referenceの導入とリンク | `/reference/react` |
| `/reference/react-server` | React入口の概要・API索引・実行例 | `/reference/react` |
| `/reference/react-server/createServerRoot` | API・引数・戻り値・メソッド・注意 | `/reference/react/createContext` |
| `/reference/react-server/defineServerOperation` | API・引数・戻り値・エラー・使用例への導線 | `/reference/react/createContext` |
| `/reference/react-server/ServerOperation` | 低水準API・props・戻り値・注意 | `/reference/react/createContext` |
| `/reference/workflow` | 関数合成・分岐・観測 | `/reference/react/useContext`のAPI/使用例の構成 |
| `/reference/result` | 値・構築・失敗の区別 | 同上。Reactと同じResult APIを提供する意味ではない |
| `/reference/result/fromThrowable` | 同期の例外境界 | 同上 |
| `/reference/result/fromPromise` | 非同期の例外境界 | 同上 |
| `/reference/validation` | 検証と明細の集約の比較 | 同上 |
| `/reference/pipelines` | 取得・計算・保存の選択と共通型 | `/reference/react`の索引の役割 |
| `/reference/pipelines/bindMutation` | 保存のAPI・戻り値・実行例 | `/reference/react/useContext`のAPI構成 |
| `/reference/pipelines/defineAction` | 取得と保存のAPI・戻り値・実行例 | 同上 |
| `/reference/pipelines/process` | 複合処理・接続・観測・実行例 | 同上 |
| `/reference/pipelines/declarations` | 関連する宣言の共通化と比較 | 同上。Reactに同じ業務APIがある意味ではない |
| `/reference/pipelines/collectEffects` | 非同期集約・並行数・実行例 | 同上 |
| `/reference/contracts` | 保存・再送・通知の境界の概要とAPI選択 | `/reference/react`の索引の役割 |
| `/reference/contracts/withReplay` | receipt再送・詳細結果・実行例・限界 | `/reference/react/useContext`のAPI構成 |
| `/reference/contracts/transactions` | 同期/非同期の保存境界と結果不明 | 同上 |
| `/reference/contracts/auditRecord` | 監査メタデータの引数・戻り値・検証 | 同上 |
| `/reference/contracts/retryEffect` | 安全条件・中断・上限と失敗 | 同上 |
| `/reference/contracts/observation` | trace・captureの選択と診断の境界 | 同上。診断APIの意味をReactと同一視しない |
| `/reference/tooling` | 検証対象とAPIの選択 | `/reference/react`の索引の役割 |
| `/reference/tooling/schemaParser` | 入力検証・成功型・issues・例外・掲載例 | `/reference/react/useContext`のAPI構成 |
| `/reference/tooling/describeFlow` | 宣言からの図・対応付け・曖昧さ・掲載例 | 同上 |
| `/reference/tooling/model-testing` | モデル定義・探索・サンプリング・結果の限界 | 同上。業務仕様の自動生成を意味しない |
| `/reference/workers` | 環境設定の説明 | 通常ドキュメントの共通構成。環境固有内容の同等性は比較しない |
| `/reference/migration` | 移行の説明 | 通常ドキュメントの共通構成。Reactの移行内容は流用しない |
| `/reference/catalog` | 公開APIの表 | `/reference/react`の索引と役割を比較。表の基本表示は`/learn/updating-arrays-in-state`と比較 |
| `/examples` | 実行可能な教材への導線 | `/learn/tutorial-tic-tac-toe` |
| 404 | 存在しないページ・戻り先 | 参照サイトでも存在しないURLを実際に開いた |

同じAPIや業務を提供するという対応表ではない。ReactのUI実装をKoyukiの経費・予約へ読み替え、Koyukiが提供しないCommunity・Blog・DOM APIを空のページとして増やさない。

## 実測と修正

1536pxと390pxで、参照8画面とKoyuki全16ページ/404を観測した。変更前は計50件、変更後のKoyukiは34件の寸法・見出し記録がある。artifactは`artifacts/react-dev-fidelity/template-comparison-before/`と`template-comparison-after/`。画像のテーマ・文言・言語は同一ではないため、画像差分の数値を一致率として使っていない。

- 通常ページのH1はすでに40px/50px、1536px時のx368/y122で一致していた。新しいタイトルサイズは導入しなかった。
- H2の上下余白を24px、H3を24px/36px・上下24pxへ揃えた。H4はブラウザ既定の17pxではなく20px/36pxとし、上下16pxを定義した。
- 学ぶことカードの見出しを24px/30pxへ合わせた。
- 課題のH4は20px/36px、下余白8px、タイトル500・番号700とした。モバイルでは番号を別行にする。Deep Diveなどの専用スタイルは維持した。
- 404は通常ページと共通の上部行を使い、H1のy82を参照と同じy122へ直した。実体のない目次を削除し、Learnへの戻り先を示す。別の404レイアウトは複製していない。

`website/tests/template-scenario.mjs`は上記のうち8件をローカルで検査し、通常の共通ブラウザ試験へ接続する。CIで外部react.devへ接続して期待値を取得する方式ではない。静的404試験でも、空の目次を配信しないことを検査する。

変更後の全体388検査が成功し、16ページの192表示ケースを含む。`template-styles-full-browser/`に結果と画像を保存した。16ページ＋404でhydration後に検索を開き、Reactの復旧エラーがないことも再確認した（`template-styles-hydration.json`）。これはローカルEgo検証で、リモートCIや本番配信の確認ではない。

その後のReference分類では、native開閉・keyboard・検索・mobile/Backの九検査を加え、全体397検査が成功した。最新の結果は`grouped-navigation-full-browser/`、17ルートのhydrationは`grouped-navigation-hydration.json`にある。JavaScript無効時の開閉/リンク移動もnative Inputで確認した。

Note/Pitfallとfooterの補正後は、四幅/二テーマの専用43検査と全体440検査が成功した（`callout-footer-consolidated-browser/`、`callout-footer-full-browser/`）。固定版にない長文展開は追加せず、静的な装飾と余白を合わせた。フッターでは重複CSSと手書きの教材一覧を整理し、ホームの旧padding指定も削除した。最新の17ルートのhydration結果は`callout-footer-hydration.json`。

## 一致と扱わないもの・残る差

- ブランド、ロゴ、日本語の本文、業務例、公開API、リンク先と文量は異なる。文字列や全ページ高さの一致は主張しない。
- React向けAPI・業務の核・実行・保存/再送・検証を、概要と目的別のReferenceへ分けた。比較が必要な関連APIは同じページで違いを示す。ReactのAPI一覧や各APIの意味と同一ではない。
- Referenceは三つの分類と親ページ・子APIの入れ子へ改善した。選択した分類はroute変更時に開き、分類はnative detailsで操作できる。親ページへ移ると子一覧が開き、子ページの表示中は祖先が開く。分類とページのタイトルを二重に定義せず、一つのmanifestから構成する。短いLearn四章は直接表示している。
- Note/Pitfallは固定版の静的な構成を確認し、アイコン・色・見出し・本文の余白を合わせた。名前がExpandableCalloutでも、この版には開閉処理がない。長文展開を未実装課題とした以前の推測は取り下げる。本文はKoyukiの説明のままで、全variantを追加したとは扱わない。
- 404にはMarkdownとして公開する内容がないため、成功しないCopy page操作を置かない。HTTPの404は維持する。
- フッターはブランドと四分類を持ち、見出し17px/30px・リンク13px/30px、二/三/五列、ホームの余白と背景を実測へ合わせた。教材名は共有索引から取得し、開発・ライセンス導線はMoreへまとめる。実在するリンクだけを使い、ブランド・文言・リンク数と折返しは参照と異なる。
- Workers固有の説明とAPI索引表はKoyuki固有で、React側に同じ内容の比較対象がない。

したがって、全ルートを観測した事実と、全テンプレートが完全一致したという判定は分ける。共通の見出し・404の差を解消した後も、上記の情報設計と部品の比較が残る。

## APIごとのReference

固定ソースの`src/content/reference/react/createContext.md`は一つのAPIを導入し、Parameters・Returns・Usageと注意点へ進む構成である。KoyukiのReact向け入口もoverviewと三APIへ分割した。型だけのexportは対応するAPIページへ置き、六exportの宣言を各ページへ生成する。rootのメソッドは同じrootページ内に残し、使用例は検証済みの元ソースをoverviewで一度掲載する。

API inventory・sidebar・検索・前後移動は同じページmanifestを使う。旧ページの全文を三箇所へコピーせず、契約の本文は対応ページへ移し、リンクを修正した。これで他のWorkflow・契約等もすべてAPI単位になったとは扱わない。React向けの親子階層はページmanifestから組み立てる。内容のない章や空のAPIページを追加したものではない。

## 親子ナビゲーション

同じ固定commitの`components/Layout/Sidebar/SidebarRouteTree.tsx`では、ページに子があるときは親ページへのリンクを表示し、選択ページと祖先から子一覧の展開を決めている。`SidebarLink.tsx`の通常リンクを通してページへ移る。Koyukiも`parentPath`を使ってこの関係を表す。React側のNext Router・react-collapsed・pointer制御タイマーはコピーせず、既存のルートとHTMLの入れ子リストで実装した。

分類の開閉と親ページへの移動は異なる。分類はページを持たないnative detailsであり、親ページのリンクはページへ移動して子一覧を表示する。矢印を押すだけで任意に開閉する別の操作にはしない。JavaScriptなしでも親への通常リンクで次のHTMLを開ける。生成前に親の存在・同一分類・循環・URLの重複を検証し、失敗時に既存の生成済みHTMLを維持する。

## 本文上部の祖先リンク

固定ソースのBreadcrumbs.tsxは祖先への通常リンクを横に並べ、長い場合は折り返す。tailwind.config.jsのtext-smは13pxである。Koyukiでもセクションと祖先ページへのリンクを表示し、タイトルはページmanifestから取得する。React向けAPIではReferenceから概要へ戻れる。セクション索引では自己リンクへaria-currentを付け、404にはLearnへの戻り先を残す。

祖先パスは既存の親検証と同時に生成し、SidebarとBreadcrumbsが共有する。本文上部は高さ32pxの固定をやめて最小高さとし、モバイルの折り返しを許可する。コピー欄は縮めず、本文タイトルを覆わない。見出しの座標をすべて同じ値へ固定する方式ではない。短いQuick Startと404の既存位置の期待値は維持する。Chevronは既存Iconへ集約し、Sidebar専用のSVG関数を削除した。Next Linkや独立したパンくず用の状態管理は導入していない。

## 業務の核のReference

WorkflowとResultへまとめていた内容を、関数合成・値としての失敗・二種類の例外境界・集約へ整理した。bindMutationは既存の保存ページへ宣言を移し、同じ説明をWorkflowにも重ねない。各ページは引数/戻り値、実行できる元ソース、例外と限界を扱う。互いに比較するcombine/collect/collectEach/foldEachは、同じ集約ページで違いを示す。空の個別ページを機械的に増やす方式ではない。

二つの公開import先で同一の宣言は、名前・元モジュール・全宣言文字列が等しいときだけ一つのcode listingへ集約する。96個すべての見出し・catalogのURLは維持し、別入口から共通宣言への通常リンクを付ける。overload配列の中身は省略しない。この整理はKoyuki固有の公開入口に対する対応であり、Reactの同じAPIを再現したものではない。

## 取得・計算・保存のReference

以前の大きな実行ページは選択のoverviewへ整理し、五つの関連ページへ説明と生成宣言を移した。Action・Process・単一保存を同じ申請モデル/Portsで比較でき、Reactのハンドラーから明示実行する形を維持する。宣言を追加すること自体を推奨せず、通常の関数・props・Hooksで足りる共通化も示す。

traceと選択captureの粒度は異なる。Processのtraceは最後のmutation内部のルールや保存も含むが、captureはその境界をcommitとして記録し、内部値を自動で展開しない。既存の実装と19契約試験を確認して明文化した。これをReactの動作やtransactionの保証へ読み替えない。


日本語のホーム見出しは、390pxで語の途中が分かれる差を実画面から修正した。home-section h2にauto-phraseを適用し、文字サイズ・英語参照の構造は維持した。320〜1920pxの八幅/二テーマで七見出しの実際の行配置を保存した（home-japanese-heading-browser/layouts.json）。390px CTAは「小さな業務から、／始めよう」。他ブラウザの同一改行、本文すべての改行、react.dev全画素一致までは確認していない。


## コード文字の文脈

useContext参照ページを390/1536px・二テーマで再測定した。コード16pxの例は導入内にあり、本文の通常コードは13.6px、inlineは導入18px/本文15.3pxだった。固定ソースのCodeBlock/ThemesとInlineCode/MDX CSSも確認し、通常コード80%、inline90%、角丸6px、secondary文字色へ補正した。導入の行高は1.625としてinlineも追従する。Koyukiの全432表示ケースでは、通常コードがある31ページとinlineがある28ページの比率も検査した。参照・前後の四ケースずつはcode-typography-comparisonに保存した。編集用CodeMirrorは今回の変更対象ではなく、通常コードの値をそのまま適用していない。


## Referenceのリンク階層

共通の文字組みを実測し、本文の17px/30px/400は維持した。Referenceの親は15px/700、子は13px/500とし、ともに行高30px/高さ46px、左余白は親20px・子24pxへ揃えた。選択時の子も500を保つ。深さごとの余白計算をCSSへ置換し、階層と選択は引き続きmanifestから決まる。common-text-comparisonに参照四条件、変更前のsource/値、変更後四条件と画像を保存した。トップリンクも行高30px/上下6pxへ合わせ、高さ42pxは維持した。初回の全体検査はreload後の1pxスクロールという前提の問題で停止し、先頭で測る前提を明記した再検査768項目は成功した。見出しの期待値自体は変更していない。


高さ400pxの選択リンクも比較した。参照元の選択APIはサイドバー中央に入り、Koyukiの深いAPIは範囲外だったため、path/menu変更時にサイドバーだけを調整した。中央寄せの結果は幅1536/390pxともy209〜255で、本文scrollY=0。既に見えるリンクとfocusは変更しない。最終版の共通772検査と37ルートのエラー0を確認し、参照・変更前・最小移動の中間版・最終版の証拠をselected-navigation-visibility等へ保持した。


## 目次の構造

固定ソースのTocはnav内のul/liでリンクを公開する。Koyukiの直接並べたリンクもul/liへ変更し、list-style:noneでもlistとして公開するroleを明示した。隣接行の余白はliへ移し、既存の位置・寸法・選択表示を保つ。変更後の型・静的51検査、共通UI24検査、全体796検査・37ルートのエラー0を確認した。ChromiumのAX treeはlistと11 listitemを公開したが、実スクリーンリーダーでの評価ではない。証拠はtoc-list-semanticsとtoc-list-full-browserに保持する。


## 表の基本表示

固定commitのsrc/styles/index.cssと、実際のupdating-arrays-in-stateページの明暗・二幅を比較した。表は本文と同じ17px/30px、下余白16px、セル12px・上揃え・固定色の罫線とし、表の見出しは通常のHTMLと同じ中央揃えへ戻した。Koyuki側の15px/26px・左右16px・左揃え上書きを除いた。11ページの44条件でページ幅と実際の内部横スクロールも確認し、最終の全体846検査と37ルートのエラー0が成功した。catalogの内容・行数・列幅はKoyuki固有であり、Reactの表と同じ情報を持つ意味ではない。画像で見つけた見出し揃えの中間版と、テーマ待機の失敗は保持し、最終版へ読み替えない。証拠はtable-comparisonとtable-aligned-full-browserにある。


## 段落・リスト・学習カードとリンク

固定MDXComponents/Link/SimpleCallout/ExternalLinkと実画面を比較した。段落はpre-wrap、ul/olは上下12pxと論理開始側24px、liは行高1.625と下4pxへ揃えた。カードは15pxを継承し、paddingは1280px未満24/24/16px、それ以上32/32/24px、境界は明暗の0.08 insetとした。専用ul/liと重複mobile見出しを除き、通常リストを共有する。独自の業務traceは既存寸法を保持した。

本文リンクはidle時に下線を出さず、hover時に参照と同じ青い境界を出す。dark時の文字と境界は異なる色で、最初のcurrentColorという仮定を実画面で訂正し、その記録を保持した。Markedの標準rendererを再利用してexternal targetを付け、header/footerも参照の開き方へ合わせた。実ブラウザで元文書の維持とopenerの分離を確認した。

六幅/明暗の専用73検査と、最終全体919検査・37ルートのエラー0が成功。432表示ケースでは10ページのリストを含む全ページの段落/リスト規則を検査する。source・変更前・初回検証・補正・最終版はprose-comparisonとprose-full-browserへ保持した。HTMLの文言や全画素の一致を示すものではない。


## 通常コードと編集用の共有

固定CodeBlock/CodeBlock.tsxとsandpack.cssを参照し、useContextの二つ目の通常ブロックを再測定した。最初の導入内ブロックは16pxであり、Koyukiの通常文脈13.6pxへ適用しない。通常ブロックは上下32px、内容上下18px・開始側20px、角丸16pxと三つのshadow、明暗の配色へ合わせた。コピーUIはKoyukiの機能として余白へ置き、前後の本文と重ならないことを確認する。home-workbenchのcopy領域は別のvariantである。

既存CodeMirrorのtoken分類を編集用とTS/TSX表示で共有し、Prismの不要になったTS/JSX import三件を除いた。Bash/SQL/JSONは既存grammarを維持する。TypeScript typeNameはdefinition役へ加えており、異なる言語の分類までReactと完全一致とは扱わない。配色は一箇所のCSS変数へ集約した。非表示の言語ラベルDOMと専用CSSを除き、125例の表示/コピー文字列が元のMarkdownと等しいことを検査した。

最終全943検査・37ルートのエラー0、型・静的53検査が成功し、24の専用条件は全体へ含まれる。macOSのnative clipboardも表示110文字と一致した。fixtureの共有ファイル漏れとボタンの待機前提の失敗は保持し、期待値を緩めていない。source・初回測定・通常文脈・変更前・最終版はreadonly-code-comparisonとreadonly-code-full-browserへ保持する。
