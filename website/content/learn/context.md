# ContextとカスタムHooks

同じRepositoryや方針を、子の業務部品へ供給します。

## Providerの範囲

useContextは最も内側のProviderを参照します。ProviderのないContextはMissingContextProviderとして構成時に失敗します。暗黙の操作者をデフォルト値から選びません。

## 要求ごとの操作者

認証はホストで行います。通常は要求ごとにApplicationを構成するか、createApplicationTemplateのscopeで操作者のProviderを供給します。共有Providerの値を要求の途中に書き換えてはいけません。

## 設定を共有するHook

普通のuseExpenseChange関数から取得・保存・receipt照会を返せます。defineOperationのfactoryに渡るnameを保存と照会へ引き継ぐことで、同じ安定名を再入力しません。

## Reactとの違い

Hooksは同期的な構成時の依存取得です。useState・useEffect・再描画・DOMの互換実装はありません。業務関数にはHooksを持ち込まず、必要な値を引数で渡します。
